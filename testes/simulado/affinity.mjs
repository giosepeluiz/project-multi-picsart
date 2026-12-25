// Aplicar no Affinity, com o Affinity de verdade aberto e o MCP ligado. Cria os próprios documentos, só mexe neles e fecha no fim.
// Uso: node affinity.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { ate, dormir } from './cdp.mjs';
import { abrir, aviso, barra, confere, entrar, falhou, fechar, salvar, sim, telaNova, terminar } from './preparar.mjs';

// ---------- Conversa direta com o Affinity, para montar a cena e conferir o resultado ----------
const BASE = 'http://[::1]:6767';
const fluxo = (await fetch(BASE + '/sse').catch(() => { throw new Error('abra o Affinity com o MCP ligado'); })).body.pipeThrough(new TextDecoderStream()).getReader();
let destino = '', resto = '', n = 0;
const espera = new Map();
(async () => {
  for (;;) {
    const { value, done } = await fluxo.read();
    if (done) return;
    resto = (resto + value).replaceAll('\r', '');
    for (let i; (i = resto.indexOf('\n\n')) >= 0; resto = resto.slice(i + 2)) {
      const d = resto.slice(0, i).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (!destino) destino = d; else { const v = JSON.parse(d); espera.get(v.id)?.(v); }
    }
  }
})().catch(() => {});
await ate(() => destino, 'MCP');
const mandar = (method, params, id = ++n) => new Promise((ok) => { espera.set(id, ok); fetch(BASE + destino, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) }); });
const inicio = { capabilities: {}, clientInfo: { name: 'teste', version: '1' } };
await mandar('initialize', { protocolVersion: '2025-11-25', ...inicio });
fetch(BASE + destino, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' });
await mandar('tools/call', { name: 'read_sdk_documentation_topic', arguments: { filename: 'preamble' } });
let sessao = '';
/** Roda no Affinity. Recusa qualquer documento que não seja o do teste. */
const af = async (corpo, livre = false) => {
  const guarda = livre ? '' : `if(!d||d.sessionUuid!=='${sessao}')throw new Error('outro documento');`;
  const script = `const {app}=require('/application.js');const d=app.documents.current;${guarda}
const {Document,NewDocumentOptions}=require('/document.js');const {Transform:T,Rectangle,Curve,PolyCurve}=require('/geometry.js');const {Shape,ShapeType}=require('/shapes.js');
const {ShapeNodeDefinition,PolyCurveNodeDefinition}=require('/nodes.js');const {AddChildNodesCommandBuilder:A,DocumentCommand:C}=require('/commands.js');const {Selection}=require('/selections.js');const {RasterFormat,Bitmap}=require('/rasterobject.js');
const no=x=>[...d.currentSpread.children.all].find(k=>k.userDescription===x);const filhos=k=>{const l=[];for(let c=k.firstChild;c;c=c.nextSibling)l.push(c);return l};
const sel=(...x)=>{d.selection=Selection.create(d,x.map(no))};
console.log('@@'+JSON.stringify((()=>{${corpo}})()??null));`;
  const r = await mandar('tools/call', { name: 'execute_script', arguments: { script } });
  const texto = r.result?.content?.map((c) => c.text).join('\n') ?? JSON.stringify(r);
  const l = texto.split('\n').find((x) => x.startsWith('@@'));
  if (!l) throw new Error('Affinity: ' + texto.slice(0, 400));
  return JSON.parse(l.slice(2));
};
const criarCena = async (formato) => {
  sessao = await af(`const op=NewDocumentOptions.createDefault();op.rasterFormat=RasterFormat.${formato};const x=Document.createFromOptions(op);return x.sessionUuid`, true);
  await af(`const put=(def,n)=>{def.userDescription=n;const b=A.create();b.setInsertionTarget(d.currentSpread);b.addNode(def);const c=b.createCommand(false);d.executeCommand(c);return c.newNodes[0]};
const forma=(t,x,y,w,h,n)=>put(ShapeNodeDefinition.create(Shape.create(t),new Rectangle(x,y,w,h)),n);
const girar=(k,g)=>{const b=k.getSpreadBaseBox(),x=b.x+b.width/2,y=b.y+b.height/2;d.executeCommand(C.createTransform(Selection.create(d,k),T.createTranslate(x,y).multiply(T.createRotate(g)).multiply(T.createTranslate(-x,-y))))};
forma(ShapeType.Rectangle,100,100,900,300,'retangulo');forma(ShapeType.Ellipse,100,500,400,600,'elipse');
girar(forma(ShapeType.Rectangle,1300,600,700,300,'girada'),0.5);girar(forma(ShapeType.Rectangle,1300,1300,700,300,'girada90'),Math.PI/2);
const pc=PolyCurve.create();const c=Curve.createEllipse(new Rectangle(0,0,500,350));c.transform(T.createTranslate(300,1500).multiply(T.createRotate(0.3)));pc.addCurve(c);
put(PolyCurveNodeDefinition.create(pc,null,null,null,null),'curva');
const ab=PolyCurve.create();ab.addCurve(Curve.createLineXY(100,2500,900,2700));put(PolyCurveNodeDefinition.create(ab,null,null,null,null),'aberta');
forma(ShapeType.Rectangle,1300,2300,300,300,'bloqueada');d.executeCommand(C.createSetEditable(Selection.create(d,no('bloqueada')),false));return 1`);
};
const fecharCena = () => af('d.closeAsync(()=>{});return 1');

/** Pixels de um PNG de 8 bits por canal, em RGBA. */
const lerPng = (b) => {
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), k = b[25] === 6 ? 4 : 3, partes = [];
  for (let i = 8; i < b.length;) { const t = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') partes.push(b.subarray(i + 8, i + 8 + t)); i += t + 12; }
  const d = zlib.inflateSync(Buffer.concat(partes)), l = w * k, s = Buffer.alloc(w * h * 4, 255), px = Buffer.alloc(l * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const a = x >= k ? px[y * l + x - k] : 0, c = y ? px[(y - 1) * l + x] : 0, e = x >= k && y ? px[(y - 1) * l + x - k] : 0, p = a + c - e;
    const pa = Math.abs(p - a), pc = Math.abs(p - c), pe = Math.abs(p - e);
    px[y * l + x] = d[y * (l + 1) + 1 + x] + [0, a, c, (a + c) >> 1, pa <= pc && pa <= pe ? a : pc <= pe ? c : e][d[y * (l + 1)]];
  }
  for (let i = 0, j = 0; i < px.length; i += k, j += 4) px.copy(s, j, i, i + k);
  return { w, h, s };
};
const soma = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s[i]) >>> 0; return x; };

const mesa = path.join(os.homedir(), 'Desktop');
const sobras = () => fs.readdirSync(mesa).filter((f) => f.startsWith('multi-picsart-temp-'));
const T = (id) => `[data-testid=${id}]`;
const MODOS = { preencher: 1, caber: 2, esticar: 3 };

try {
  await criarCena('RGBA8');
  await abrir();
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  const t = await telaNova();
  await entrar(t, 'conta_um');
  const foto = async (id) => { await t.js(`document.querySelector('${T('panel-close')}')?.click()`); await t.clicar('#g-' + id); await ate(() => t.js('document.querySelector("#aberta").title === "Arraste a imagem para outro app"'), 'original pronto', 60000); };
  // O botão some com altura zero quando não há forma: a posição diz se ele está na tela.
  const botao = async (nome) => { const a = (await t.sombra()).find((x) => x.tag === 'BUTTON' && x.texto === nome); return !!a && !!(await t.manda('DOM.getBoxModel', { nodeId: a.id }).catch(() => null)); };
  const olhar = () => t.js('dispatchEvent(new Event("focus"))');
  const temBotao = async (nome) => { await olhar(); await dormir(400); return botao(nome); };
  const janela = () => barra.js('!document.querySelector("#affinity").hidden && !document.querySelector("#aplicar").disabled && !!document.querySelector("#previa image")');
  const efeito = () => barra.js('document.querySelector("#efeito").textContent');
  const abrirJanela = async (nome) => { await olhar(); await ate(() => botao(nome), 'botão ' + nome); await t.clicarSombra(nome); await ate(janela, 'prévia', 30000); };
  const aplicar = async (forma, modo, { nome = 'Aplicar no Affinity', print } = {}) => {
    await af(`sel('${forma}');return 1`);
    await abrirJanela(nome);
    await barra.clicar(`#modos label:nth-child(${MODOS[modo]})`);
    if (print) { await dormir(200); await salvar(barra, print); }
    const texto = await efeito();
    const ini = Date.now();
    await barra.clicar('#aplicar');
    await ate(async () => { const e = await barra.js('document.querySelector("#efeito.erro")?.textContent'); if (e) throw new Error(e); return barra.js('document.querySelector("#affinity").hidden'); }, 'aplicar ' + forma, 180000);
    return { texto, ms: Date.now() - ini };
  };
  // Cantos da imagem na página, vindos do Affinity.
  const imagem = (forma) => af(`const f=no('${forma}'),i=filhos(f).filter(x=>x.isImageNode);if(!i.length)return {n:0};const r=i[0].rasterInterface,m=i[0].baseToSpreadTransform.data,p=(x,y)=>[m[0]*x+m[1]*y+m[2],m[3]*x+m[4]*y+m[5]],b=i[0].baseBoxInterface.baseBox;return {n:i.length,id:String(i[0].nodeId),nome:i[0].userDescription,w:r.width,h:r.height,c:[p(b.x,b.y),p(b.x+b.width,b.y),p(b.x,b.y+b.height)]}`);
  /** Soma dos pixels da imagem que está na forma. */
  const pixels = (forma) => af(`const i=filhos(no('${forma}'))[0].rasterInterface;const b=Bitmap.create(i.width,i.height,i.format);i.copyTo(b,{x:0,y:0,width:i.width,height:i.height},0,0);const p=b.createCompatibleBuffer(true);b.copyTo(p,{x:0,y:0,width:i.width,height:i.height},0,0);const u=new Uint8Array(p.buffer),l=p.rowBytes||p.stride||u.length/i.height;let x=5381;for(let y=0;y<i.height;y++)for(let k=0;k<i.width*4;k++)x=((x*33)^u[y*l+k])>>>0;return {x,l}`).catch((e) => ({ erro: e.message }));
  // Conta feita aqui, sem usar a do app.
  const FORMAS = { retangulo: [550, 250, 900, 300, 0], elipse: [300, 800, 400, 600, 0], girada: [1650, 750, 700, 300, 0.5], girada90: [1650, 1450, 300, 700, 0] };
  const confereLugar = (nome, forma, modo, i) => {
    const [cx, cy, l, a, g] = FORMAS[forma], ex = l / i.w, ey = a / i.h, e = modo === 'preencher' ? Math.max(ex, ey) : Math.min(ex, ey);
    const w = modo === 'esticar' ? l : i.w * e, h = modo === 'esticar' ? a : i.h * e;
    const p = (x, y) => [cx + x * Math.cos(g) - y * Math.sin(g), cy + x * Math.sin(g) + y * Math.cos(g)];
    const quero = [p(-w / 2, -h / 2), p(w / 2, -h / 2), p(-w / 2, h / 2)];
    const erro = Math.max(...quero.flatMap((q, k) => q.map((v, j) => Math.abs(v - i.c[k][j]))));
    confere(`${nome}: lugar, tamanho e giro`, i.n === 1 && erro < 0.05, `erro ${erro.toFixed(4)} px`);
  };

  confere('site só pode perguntar e abrir', (await t.js('Promise.all(["affinity_forma","affinity_previa","affinity_aplicar"].map(c=>__TAURI_INTERNALS__.invoke(c,{ajuste:"caber"}).then(()=>"PASSOU",()=>"negado"))).then(String)')) === 'negado,negado,negado');
  await af('d.selection=null;return 1');
  await foto('pequena');
  confere('sem forma selecionada, sem botão', !(await temBotao('Aplicar no Affinity')));
  for (const f of ['aberta', 'bloqueada']) { await af(`sel('${f}');return 1`); confere(`${f}: sem botão`, !(await temBotao('Aplicar no Affinity'))); }
  await af("sel('retangulo','elipse');return 1");
  confere('duas formas: sem botão', !(await temBotao('Aplicar no Affinity')));
  await af("sel('retangulo');return 1");
  confere('uma forma: botão aparece', await ate(() => temBotao('Aplicar no Affinity'), 'botão'));
  await salvar(t, 'a-botao');
  // Com o botão a mais, o menu Use photo continua inteiro em janelas baixas.
  for (const [w, h] of [[1366, 640], [920, 760], [800, 500]]) {
    await t.manda('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await t.js(`versao='rail';abrirFoto(document.querySelector('#g-pequena').src.replace('r=480','r=1440'))`);
    await ate(() => temBotao('Aplicar no Affinity'), 'botão em ' + w);
    await dormir(350);
    await t.clicar(T('generation-use-menu'));
    await ate(async () => (await t.sombra()).some((x) => x.tag === 'BUTTON' && x.texto === 'Animate'), 'menu em ' + w);
    confere(`menu Use photo inteiro em ${w}x${h}, com o botão do Affinity`, await t.js(`(()=>{const p=document.querySelector('${T('generation-use-menu-popover')}'),r=p.getBoundingClientRect();return [[r.x+12,r.y+12],[r.right-12,r.y+12],[r.x+12,r.bottom-12],[r.right-12,r.bottom-12]].every(([x,y])=>p.contains(document.elementFromPoint(x,y)))})()`));
    await salvar(t, `a-usar-${w}x${h}`);
  }
  await t.manda('Emulation.clearDeviceMetricsOverride');
  await foto('pequena');

  const png = lerPng(fs.readFileSync(path.join(sim, 'previa.png')));
  for (const formato of ['RGBA8', 'RGBAUF']) {
    if (formato !== 'RGBA8') { await fecharCena(); await criarCena(formato); }
    for (const forma of ['retangulo', 'elipse', 'girada', 'girada90', 'curva']) for (const modo of Object.keys(MODOS)) {
      const nome = `${formato} ${forma} ${modo}`;
      const { texto } = await aplicar(forma, modo, { print: formato === 'RGBA8' && `a-${forma}-${modo}` });
      const i = await imagem(forma);
      if (FORMAS[forma]) confereLugar(nome, forma, modo, i); else confere(`${nome}: imagem dentro da forma`, i.n === 1, texto);
      confere(`${nome}: tamanho original`, i.w === png.w && i.h === png.h);
      if (nome === 'RGBA8 retangulo preencher') {
        const r = await pixels('retangulo');
        confere('pixels iguais aos do original', r.x === soma(png.s), JSON.stringify(r));
      }
      await af('d.undo();return 1');
      const v = await imagem(forma);
      if (v.n) confere(nome + ': um Ctrl+Z desfaz', false);
    }
  }
  confere('um Ctrl+Z desfez cada uma', true);

  // Posição livre: arrasta a imagem e um canto, numa forma girada. O Affinity recebe o que a prévia mostrava.
  await af("sel('girada');return 1");
  await abrirJanela('Aplicar no Affinity');
  await barra.clicar('#modos label:nth-child(1)');
  const rato = async (de, ate_, extra = {}) => { await barra.mouse('mouseMoved', ...de, { button: 'none' }); await barra.mouse('mousePressed', ...de); for (const k of [.3, .7, 1]) await barra.mouse('mouseMoved', de[0] + (ate_[0] - de[0]) * k, de[1] + (ate_[1] - de[1]) * k, { buttons: 1, ...extra }); await barra.mouse('mouseReleased', ...ate_, extra); };
  const alca = (i) => barra.js(`(()=>{const r=document.querySelector('#previa .alca[data-acao=canto][data-i="${i}"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  // Lugar da imagem na prévia, sem o giro da forma: [centro x, centro y, largura, altura, giro].
  const quadro = () => barra.js("(()=>{const b=document.querySelector('#previa .borda'),t=b.parentNode.getAttribute('transform').match(/translate\\(([^ ]+) ([^)]+)\\) rotate\\(([^)]+)/);return [+t[1],+t[2],+b.getAttribute('width'),+b.getAttribute('height'),+t[3]]})()");
  /** Compara os cantos que o Affinity recebeu com o que a prévia mostrava. */
  const comoNaPrevia = (nome, forma, i, [x, y, w, h, giro], [fx, fy] = [1, 1]) => {
    const [cx, cy, , , g] = FORMAS[forma], gira = ([a, b], r) => [a * Math.cos(r) - b * Math.sin(r), a * Math.sin(r) + b * Math.cos(r)];
    const p = (a, b) => { const d = gira([a * fx * w / 2, b * fy * h / 2], giro * Math.PI / 180), e = gira([x + d[0], y + d[1]], g); return [cx + e[0], cy + e[1]]; };
    const er = Math.max(...[p(-1, -1), p(1, -1), p(-1, 1)].flatMap((q, k) => q.map((v, j) => Math.abs(v - i.c[k][j]))));
    confere(nome, er < .05, `erro ${er.toFixed(4)} px`);
  };
  const centroPrevia = await barra.centro('#previa');
  const q0 = await quadro();
  await rato(centroPrevia, [centroPrevia[0] + 40, centroPrevia[1] + 25]);
  const q1 = await quadro();
  confere('arrastar move sem mudar o tamanho', Math.abs(q1[2] - q0[2]) < .01 && (Math.abs(q1[0] - q0[0]) > 5 || Math.abs(q1[1] - q0[1]) > 5), JSON.stringify([q0, q1]));
  confere('posição livre: nenhum ajuste marcado', await barra.js('!document.querySelector("#modos :checked")'));
  const canto = await alca(2);
  await rato(canto, [canto[0] - 60, canto[1] - 40]);
  const q2 = await quadro();
  confere('canto redimensiona, mantém a proporção e o canto oposto', q2[2] < q1[2] && Math.abs(q2[2] / q2[3] - q1[2] / q1[3]) < 1e-3 && Math.abs(q2[0] - q2[2] / 2 - q1[0] + q1[2] / 2) < .01 && Math.abs(q2[1] - q2[3] / 2 - q1[1] + q1[3] / 2) < .01, JSON.stringify([q1, q2]));
  await dormir(200);
  await salvar(barra, 'a-livre');
  await barra.clicar('#aplicar');
  await ate(() => barra.js('document.querySelector("#affinity").hidden'), 'aplicar livre', 60000);
  comoNaPrevia('Affinity recebe a posição da prévia', 'girada', await imagem('girada'), q2);
  await af('d.undo();return 1');
  await abrirJanela('Aplicar no Affinity');
  await barra.js('document.querySelector("#previa").focus()');
  const q3 = await quadro();
  await barra.tecla('ArrowRight', 'ArrowRight', 39);
  await barra.tecla('-', 'Minus', 189);
  const q4 = await quadro();
  confere('teclado move e diminui', q4[2] < q3[2] && q4[0] > q3[0], JSON.stringify([q3, q4]));
  await barra.clicar('#modos label:nth-child(1)');
  confere('escolher um ajuste desfaz a posição livre', JSON.stringify(await quadro()) === JSON.stringify(q3) && await barra.js('document.querySelector("#modos :checked").value==="preencher"'));
  await barra.clicar('#cancelar-affinity');
  await ate(() => barra.js('document.querySelector("#fundo").hidden'), 'cancelar');

  // Editor: girar, espelhar, recortar, zoom, desfazer e refazer. Em RGB/8, para comparar os pixels.
  await fecharCena(); await criarCena('RGBA8');
  const usar = (nome) => barra.clicar(`[data-ferramenta=${nome}]`);
  const valorDe = (nome) => barra.js(`document.querySelector('[data-ferramenta=${nome}]').textContent`);
  const vista = () => barra.js("document.querySelector('#previa').getAttribute('viewBox')");
  const parte = () => barra.js("document.querySelector('#previa g svg').getAttribute('viewBox').split(' ').map(Number)");
  const perto = (a, b, folga = .01) => a.every((v, k) => Math.abs(v - b[k]) <= folga);
  const abrirEditor = async (forma) => { await af(`sel('${forma}');return 1`); await abrirJanela('Aplicar no Affinity'); await barra.clicar('#modos label:nth-child(1)'); };
  const aplicarEditor = async () => { await barra.clicar('#aplicar'); await ate(async () => { const e = await barra.js('document.querySelector("#efeito.erro")?.textContent'); if (e) throw new Error(e); return barra.js('document.querySelector("#affinity").hidden'); }, 'aplicar edição', 60000); };
  await abrirEditor('girada');
  const e0 = await quadro();
  confere('começa sem nada para desfazer', await barra.js("document.querySelector('[data-ferramenta=desfazerEdicao]').disabled && document.querySelector('[data-ferramenta=recomecar]').disabled"));
  await usar('girarDireita');
  const e1 = await quadro(), tela90 = [e1[3], e1[2]];
  confere('girar 90° continua preenchendo a forma', e1[4] === 90 && tela90[0] >= 699.9 && tela90[1] >= 299.9 && Math.min(tela90[0] - 700, tela90[1] - 300) < .1, JSON.stringify(e1));
  await barra.tecla('z', 'KeyZ', 90, 2);
  confere('Ctrl+Z na janela volta', perto(await quadro(), e0));
  await barra.tecla('y', 'KeyY', 89, 2);
  confere('Ctrl+Y refaz', perto(await quadro(), e1));
  await usar('endireitar');
  confere('deixar reta na página desconta o giro da forma', Math.abs((await quadro())[4] + .5 * 180 / Math.PI) < 1e-6, JSON.stringify(await quadro()));
  await barra.js("(()=>{const c=document.querySelector('#angulo');c.focus();c.value='12,5';c.blur();c.dispatchEvent(new Event('change'))})()");
  confere('ângulo digitado, com vírgula', (await quadro())[4] === 12.5);
  const deGiro = await barra.js("(()=>{const r=document.querySelector('#previa .alca[data-acao=girar]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  await rato(deGiro, [deGiro[0] + 70, deGiro[1] + 30]);
  const e2 = await quadro();
  confere('alça de cima gira a imagem', e2[4] > 15 && perto(e2.slice(0, 2), [0, 0]), JSON.stringify(e2));
  const v0 = await vista();
  await usar('aproximar');
  confere('zoom muda a vista e não a imagem', (await vista()) !== v0 && perto(await quadro(), e2) && (await valorDe('ajustarTela')) === '125%', await valorDe('ajustarTela'));
  await barra.mouse('mouseWheel', ...centroPrevia, { button: 'none', deltaX: 0, deltaY: -240 });
  await ate(async () => (await valorDe('ajustarTela')) !== '125%', 'zoom pela roda');
  confere('roda do mouse aproxima', parseInt(await valorDe('ajustarTela')) > 125, await valorDe('ajustarTela'));
  await dormir(200);
  await salvar(barra, 'e-zoom');
  await barra.tecla('0', 'Digit0', 48, 2);
  confere('Ctrl+0 enquadra tudo', (await valorDe('ajustarTela')) === '100%' && (await vista()) === v0);
  await salvar(barra, 'e-giro');
  await usar('espelharH');
  await usar('recortar');
  confere('recorte mostra as proporções', await barra.js("document.querySelector('#modos').hidden && !document.querySelector('#proporcoes').hidden && document.querySelector('#aplicar').textContent==='Concluir'"));
  await dormir(200);
  await salvar(barra, 'e-recorte-livre');
  // Com o mouse em cima ou desligado, o botão aceso continua na cor de destaque.
  confere('botões acesos ficam visíveis', await barra.js("['recortar','espelharH'].every(n=>getComputedStyle(document.querySelector('[data-ferramenta='+n+']')).backgroundColor===getComputedStyle(document.querySelector('#aplicar')).backgroundColor)"));
  await barra.clicar('#proporcoes button:nth-child(4)');
  const recorte = () => barra.js("['x','y','width','height'].map(k=>+document.querySelector('#previa .quadro').getAttribute(k))");
  const r0 = await recorte();
  confere('proporção 1:1', Math.abs(r0[2] - r0[3]) < 1e-6 && Math.abs(r0[2] - Math.min(png.w, png.h)) < 1e-6, JSON.stringify(r0));
  const pega = await barra.js("(()=>{const r=document.querySelector('#previa .alca[data-acao=corte][data-i=\"0\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  await rato(pega, [pega[0] + 60, pega[1] + 40]);
  const r1 = await recorte();
  confere('canto do recorte mantém a proporção e o lado oposto', r1[2] < r0[2] && Math.abs(r1[2] - r1[3]) < 1e-6 && perto([r1[0] + r1[2], r1[1] + r1[3]], [r0[0] + r0[2], r0[1] + r0[3]]), JSON.stringify([r0, r1]));
  await dormir(200);
  await salvar(barra, 'e-recorte');
  await barra.clicar('#aplicar');
  await ate(() => barra.js("!document.querySelector('#modos').hidden"), 'fim do recorte');
  const p1 = await parte(), e3 = await quadro();
  confere('recorte em pixels inteiros', p1.every((v) => Math.abs(v - Math.round(v)) < 1e-6) && Math.abs(p1[2] - r1[2]) <= 1, JSON.stringify(p1));
  await salvar(barra, 'e-pronto');
  await aplicarEditor();
  const i3 = await imagem('girada');
  comoNaPrevia('Affinity recebe giro, espelho e recorte', 'girada', i3, e3, [-1, 1]);
  confere('Affinity recebe só a parte recortada', i3.w === Math.round(p1[2]) && i3.h === Math.round(p1[3]), `${i3.w} × ${i3.h}`);
  { const [x, y, w, h] = p1.map(Math.round), s = Buffer.concat(Array.from({ length: h }, (_, l) => png.s.subarray(((y + l) * png.w + x) * 4, ((y + l) * png.w + x + w) * 4)));
    const r = await pixels('girada');
    confere('recorte com os mesmos pixels do original', r.x === soma(s), JSON.stringify(r)); }
  await af('d.undo();return 1');
  confere('um Ctrl+Z no Affinity desfaz a edição toda', (await imagem('girada')).n === 0);
  // Recorte depois de mover: o que continua aparecendo não sai do lugar.
  await abrirEditor('retangulo');
  await usar('espelharV');
  await rato(centroPrevia, [centroPrevia[0] + 40, centroPrevia[1] + 25]);
  const m0 = await quadro();
  await usar('recortar');
  const lado = await barra.js("(()=>{const r=document.querySelector('#previa .alca[data-acao=corte][data-i=\"6\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  await rato(lado, [lado[0], lado[1] - 60]);
  await barra.clicar('#aplicar');
  await ate(() => barra.js("!document.querySelector('#modos').hidden"), 'fim do recorte');
  const m1 = await quadro(), p2 = await parte();
  // Com o espelho vertical, cortar embaixo na imagem tira de cima na forma.
  confere('recorte não move o que continua aparecendo', Math.abs((m1[1] + m1[3] / 2) - (m0[1] + m0[3] / 2)) < .01 && Math.abs(m1[2] - m0[2]) < .01 && Math.abs(m1[3] / m0[3] - p2[3] / png.h) < 1e-6, JSON.stringify([m0, m1, p2]));
  await usar('centralizar');
  confere('centralizar', perto((await quadro()).slice(0, 2), [0, 0]));
  await usar('recomecar');
  confere('recomeçar volta ao início', perto(await parte(), [0, 0, png.w, png.h]) && await barra.js('document.querySelector("#modos :checked").value==="preencher"'));
  await usar('recortar');
  await barra.tecla('Escape', 'Escape', 27);
  confere('Esc sai do recorte sem fechar', await barra.js("!document.querySelector('#affinity').hidden && !document.querySelector('#modos').hidden"));
  for (const [w, h] of [[1366, 640], [920, 760], [800, 500]]) {
    await barra.manda('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await dormir(300);
    const x = await barra.js("(()=>{const r=e=>e.getBoundingClientRect(),j=r(document.querySelector('#affinity')),p=r(document.querySelector('#previa')),a=r(document.querySelector('#aplicar'));const f=[...document.querySelectorAll('#ferramentas button')].map(r);return {previa:[Math.round(p.width),Math.round(p.height)],cabe:j.right<=innerWidth&&j.bottom<=innerHeight&&a.bottom<=j.bottom&&f.every(b=>b.left>=j.left&&b.right<=j.right&&b.top>=j.top&&b.bottom<=p.top+1)}})()");
    confere(`editor cabe em ${w}x${h}`, x.cabe && x.previa[0] >= 300 && x.previa[1] >= 180, JSON.stringify(x));
    await salvar(barra, `e-${w}x${h}`);
  }
  await barra.manda('Emulation.clearDeviceMetricsOverride');
  await barra.clicar('#cancelar-affinity');
  await ate(() => barra.js('document.querySelector("#fundo").hidden'), 'cancelar');

  // Alterar na forma: troca a do app, e não toca no que já estava lá.
  await aplicar('elipse', 'caber');
  const um = await imagem('elipse');
  await aviso(t, 'Imagem aplicada na forma');
  await foto('alfa');
  await aplicar('elipse', 'preencher', { nome: 'Alterar na forma', print: 'a-alterar' });
  const dois = await imagem('elipse');
  confere('Alterar troca a imagem em vez de duplicar', dois.n === 1 && dois.id !== um.id && dois.nome === 'alfa', JSON.stringify([um.nome, dois.nome]));
  await af('d.undo();return 1');
  confere('um Ctrl+Z volta à imagem anterior', (await imagem('elipse')).nome === um.nome);
  confere('lembra o último ajuste', await (async () => { await af("sel('retangulo');return 1"); await abrirJanela('Aplicar no Affinity'); return barra.js('document.querySelector("#modos :checked").value === "preencher"'); })());

  // Documento trocado com a janela aberta: recusa em vez de aplicar no lugar errado.
  const primeiro = sessao;
  await criarCena('RGBA8');
  await barra.clicar('#aplicar');
  confere('documento trocado é recusado', (await ate(async () => { const x = await efeito(); return x.startsWith('O documento mudou') || x.startsWith('Selecione') ? x : null; }, 'recusa')).length > 0 && (await imagem('retangulo')).n === 0);
  await salvar(barra, 'a-recusa');
  await barra.clicar('#cancelar-affinity');
  await ate(() => barra.js('document.querySelector("#fundo").hidden'), 'cancelar');
  await fecharCena();
  await dormir(500);
  sessao = primeiro;

  // 8K em RGB/8 e no formato mais pesado.
  await foto('grande');
  for (const formato of ['RGBA8', 'RGBAUF']) {
    await fecharCena(); await dormir(300); await criarCena(formato);
    const { ms } = await aplicar('girada', 'preencher', { print: formato === 'RGBA8' && 'a-8k' });
    const i = await imagem('girada');
    confereLugar(`8K em ${formato}`, 'girada', 'preencher', i);
    confere(`8K em ${formato}: ${i.w} × ${i.h}`, i.w === 9984 && i.h === 6656, ms + ' ms');
  }
  confere('nenhum arquivo ficou na Área de Trabalho', !sobras().length, sobras().join());
  confere('sem erros nas telas', !barra.erros.length && !t.erros.length, [...barra.erros, ...t.erros].join('\n'));
  await fecharCena();
  await fechar();
} catch (e) { falhou(e.stack); if (barra) await salvar(barra, 'falha').catch(() => {}); await fecharCena().catch(() => {}); } finally { terminar(); }
