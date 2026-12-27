// Copiar e baixar em medida menor: a seta do Copiar, o botão direito e o menu do Download.
// Uso: node reduzir.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>   (substitui a área de transferência)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, porDica, telas } from './cdp.mjs';
import { abrir, app, aqui, aviso, barra, confere, doServidor, emPortugues, entrar, falhou, fechar, PORTA, saida, salvar, telaNova, terminar } from './preparar.mjs';

const T = (id) => `[data-testid=${id}]`;
const powershell = (nome, ...args) => execFileSync('powershell', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(aqui, nome), ...args], { encoding: 'latin1' }).trim();
const salvarEm = (alvo) => /sugerido=(.*)/.exec(powershell('salvar.ps1', String(app.pid), alvo))?.[1].trim();
const definir = (valor) => barra.js(`__TAURI_INTERNALS__.invoke("definir",{chave:"formato",valor:"${valor}"})`);
let t;
const textos = async () => (await t.sombra()).filter((x) => x.tag === 'BUTTON').map((x) => x.texto);
const tem = (inicio, ms) => ate(async () => (await textos()).find((x) => x.startsWith(inicio)), 'botão ' + inicio, ms);
const clicarDica = async (dica) => t.clicarEm(...(await porDica(t, dica)));
/** Compara com o original, reduzido pelo navegador à mesma medida, em 40 × 40 quadros: a maior diferença entre as médias de cor, de 0 a 255. */
const diferenca = (arquivo, tipo, id) => t.js(`(async()=>{
  const medias=(i)=>{const l=i.width,a=i.height,c=new OffscreenCanvas(l,a).getContext('2d',{willReadFrequently:true}),v=new Float64Array(6400),n=new Float64Array(1600);c.drawImage(i,0,0);
    const p=c.getImageData(0,0,l,a).data;for(let y=0,k=0;y<a;y++)for(let x=0;x<l;x++,k+=4){const q=(y*40/a|0)*40+(x*40/l|0),f=p[k+3]/255;v[q*4]+=p[k]*f;v[q*4+1]+=p[k+1]*f;v[q*4+2]+=p[k+2]*f;v[q*4+3]+=p[k+3];n[q]++}
    return v.map((x,k)=>x/n[k>>2])};
  const a=await createImageBitmap(new Blob([Uint8Array.from(atob('${fs.readFileSync(arquivo).toString('base64')}'),c=>c.charCodeAt(0))],{type:'${tipo}'}));
  const b=await createImageBitmap(await(await fetch('https://gcdn.picsart.com/orig/${id}')).blob(),{resizeWidth:a.width,resizeHeight:a.height,resizeQuality:'high'}),x=medias(a),y=medias(b);
  return x.reduce((m,w,k)=>Math.max(m,Math.abs(w-y[k])),0)})()`);
const tamanho = (f) => { const b = fs.readFileSync(f); if (b[0] === 0x89) return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; for (let i = 2; ; i += 2 + b.readUInt16BE(i + 2)) if ([0xc0, 0xc2].includes(b[i + 1])) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; };

try {
  await abrir();
  await emPortugues();
  t = await telaNova();
  await entrar(t, 'conta_um');
  await t.clicar('#g-grande');
  await ate(() => t.js('document.querySelector("#aberta").title === "Arraste a imagem para outro app"'), 'original pronto', 60000);
  const buscas = doServidor().length;

  // Pela seta do Copiar.
  await clicarDica('Copiar reduzido');
  await tem('10% menor 8');
  const lista = await textos();
  confere('cada opção mostra a medida final', ['10% menor 8986 × 5990', '25% menor 7488 × 4992', '50% menor 4992 × 3328', 'Outro tamanho'].every((x) => lista.includes(x)), lista.join(' | '));
  confere('mostra a medida do original', (await t.sombra()).some((x) => x.tag === 'DIV' && x.texto.includes('Original: 9984 × 6656 px')));
  await dormir(200);
  await salvar(t, 'r-copiar');
  await clicarDica('Copiar reduzido');
  confere('a seta também fecha', !(await textos()).some((x) => x.startsWith('10%')));
  await clicarDica('Copiar reduzido');
  await tem('50% menor');
  await t.tecla('Escape', 'Escape', 27);
  confere('Esc fecha o menu, e não a foto', !(await textos()).some((x) => x.startsWith('10%')) && await t.js('!!document.querySelector("#aberta")'));
  await clicarDica('Copiar reduzido');
  let ini = Date.now();
  await t.clicarSombra('50% menor');
  await aviso(t, 'Reduzindo a imagem', 5000);
  await salvar(t, 'r-reduzindo');
  await aviso(t, 'Imagem reduzida copiada 4992 × 3328 px. É só colar.', 60000);
  console.log('      reduzir e copiar 8K:', Date.now() - ini, 'ms');
  await salvar(t, 'r-copiado');

  // Pelo botão direito, com PNG como preferido: a área de transferência tem de trazer os mesmos pixels do arquivo.
  await definir('png');
  await t.clicar(T('panel-close'));
  await dormir(400);
  await t.clicar('#g-grande', 'right');
  await tem('Baixar reduzido (PNG)');
  await dormir(200);
  await salvar(t, 'r-direito');
  await t.clicarSombra('Baixar reduzido (PNG)');
  confere('a última redução fica marcada', (await tem('50% menor')) === '50% menor 4992 × 3328');
  await salvar(t, 'r-direito-medidas');
  await t.clicarSombra('Baixar reduzido');
  confere('dá para voltar ao menu', (await textos()).includes('Copiar original') && !(await textos()).some((x) => x.startsWith('50%')));
  await t.clicarSombra('Baixar reduzido (PNG)');
  await t.clicarSombra('50% menor');
  const png = path.join(saida, 'metade.png');
  const nome = salvarEm(png);
  confere('o nome sugerido leva a medida', / 4992x3328(\.png)?$/.test(nome), nome);
  await aviso(t, 'Imagem salva 4992 × 3328 px', 60000);
  const area = powershell('area.ps1', png);
  confere('reduzida na área de transferência, em PNG e bitmap', ['png=igual', 'dib=igual', 'historico=0', '4992x3328'].every((x) => area.includes(x)), area);
  await definir('original');

  // Menu do Download, com um tamanho livre e só pelo teclado.
  await t.clicar('#g-grande');
  await ate(() => t.js(`document.querySelector('${T('generation-download')}')?.title === 'Baixar original'`), 'foto aberta');
  await t.clicar(T('generation-download-options'));
  await tem('JPEG XL');
  const menu = await textos();
  const doSite = () => t.js("!!document.querySelector('[data-testid=generation-download-popover]')"), abertoAntes = await doSite();
  await clicarDica('Copiar reduzido');
  await ate(async () => (await textos()).some((x) => x.startsWith('10% menor')), 'menu da seta', 5000);
  confere('a seta do Copiar fecha o menu do Download', abertoAntes && !(await doSite()));
  await t.clicar('[data-testid=generation-download-options]');
  await ate(async () => (await textos()).some((x) => x.startsWith('Original ')), 'menu do Download', 5000);
  confere('o menu do Download fecha o da seta', !(await textos()).some((x) => x.startsWith('10% menor')));
  confere('Baixar reduzido vem logo depois do Original', menu[menu.findIndex((x) => x.startsWith('Original ')) + 1] === 'Baixar reduzido', menu.join(' | '));
  await salvar(t, 'r-baixar');
  await t.clicarSombra('Baixar reduzido');
  await dormir(200);
  await salvar(t, 'r-baixar-medidas');
  await t.clicarSombra('Outro tamanho');
  await tem('Baixar 5990 × 3994');
  await t.js('window.setas=0;addEventListener("keydown",(e)=>{if(e.key.startsWith("Arrow"))setas++})');
  for (let i = 0; i < 3; i++) await t.tecla('ArrowRight', 'ArrowRight', 39);
  await tem('Baixar 4493 × 2995');
  confere('a medida acompanha o controle, e o site não vê as setas', (await t.js('setas')) === 0);
  await salvar(t, 'r-outro');
  const jpg = path.join(saida, 'livre.jpg');
  await t.clicarSombra('Baixar 4493 × 2995');
  salvarEm(jpg);
  await aviso(t, 'Imagem salva 4493 × 2995 px', 60000);
  confere('JPEG continua JPEG, na medida mostrada', tamanho(jpg) === '4493x2995', tamanho(jpg));
  const d = await diferenca(jpg, 'image/jpeg', 'grande');
  confere('é a mesma imagem', d < 2, d.toFixed(2));
  confere('o formato preferido e o último usado não mudam', (await t.js(`document.querySelector('${T('generation-download')}').title`)) === 'Baixar original');
  confere('nada foi buscado de novo no site', doServidor().slice(buscas).split('\n').filter((x) => x.includes('/orig/')).length <= 1);

  // Transparência: a parte vazia continua vazia.
  await t.clicar(T('panel-close'));
  await t.clicar('#g-alfa', 'right');
  await tem('Copiar reduzido');
  await t.clicarSombra('Copiar reduzido');
  confere('sem abrir a foto, a medida aparece quando o original chega', (await tem('25% menor 3', 30000)) === '25% menor 3072 × 2048');
  await t.clicarSombra('25% menor');
  await aviso(t, 'Imagem reduzida copiada 3072 × 2048 px', 60000);
  await t.clicar('#g-alfa', 'right');
  await t.clicarSombra('Baixar reduzido');
  await t.clicarSombra('25% menor');
  const alfa = path.join(saida, 'alfa.png');
  salvarEm(alfa);
  await aviso(t, 'Imagem salva 3072 × 2048 px', 60000);
  const a2 = powershell('area.ps1', alfa), d2 = await diferenca(alfa, 'image/png', 'alfa');
  confere('transparência igual na área e no arquivo', a2.includes('png=igual') && a2.includes('dib=igual') && d2 < 2, `${a2} ${d2.toFixed(2)}`);

  // Pedido fora da faixa não passa, venha de onde vier.
  for (const n of [0, 95, -5, 1000]) confere(`redução de ${n}% é recusada`, (await t.js(`__TAURI_INTERNALS__.invoke("copiar",{url:"https://gcdn.picsart.com/orig/alfa",reducao:${n},previa:null}).then(()=>"ACEITOU",()=>"recusado")`)) === 'recusado');

  // Últimas cópias: cada medida é uma cópia, e repetir traz a mesma.
  await t.js('__TAURI_INTERNALS__.invoke("lateral",{aba:"fotos"})');
  const lateral = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel'));
  const copias = () => lateral.js('[...document.querySelectorAll(".tira .miniatura")].map(b=>b.title)');
  await ate(async () => (await copias()).length === 2, 'duas cópias na lista');
  confere('últimas cópias com a medida reduzida', (await copias())[0].includes('3072 × 2048') && (await copias())[1].includes('4992 × 3328'), (await copias()).join(' | '));
  await lateral.clicar('.tira .miniatura:nth-child(2)');
  await ate(() => lateral.js('document.querySelector("#recado").innerText.includes("4992 × 3328")'), 'copiada de novo', 20000);
  confere('copiar de novo traz a mesma redução', powershell('area.ps1', png).includes('png=igual'));

  // Janela baixa: os menus ficam inteiros.
  await t.manda('Emulation.setDeviceMetricsOverride', { width: 800, height: 500, deviceScaleFactor: 1, mobile: false });
  const [x, y] = await t.centro('#g-grande');
  await t.clicarEm(x, Math.min(y, 480), 'right');
  await tem('Copiar reduzido');
  await t.clicarSombra('Copiar reduzido');
  await dormir(200); // o menu se ajeita de novo na janela
  await t.clicarSombra('Outro tamanho');
  await dormir(200);
  await salvar(t, 'r-baixa');
  const b = (await t.sombra()).find((z) => z.tag === 'DIV' && z.texto.startsWith('Copiar reduzido')), { model: { border: q } } = await t.manda('DOM.getBoxModel', { nodeId: b.id });
  confere('menu inteiro numa janela de 800 × 500', q[0] >= 0 && q[1] >= 0 && q[4] <= 800 && q[5] <= 500, q.join());
  confere('sem erros de script', !t.erros.length, t.erros.join(' | '));
  await fechar();
} catch (e) { falhou(e.message); if (t) await salvar(t, 'falha').catch(() => {}); } finally { terminar(); }
