// Variáveis nos prompts, explicação dos campos, largura do painel e botões de perfil com nome longo.
// Uso: node variaveis.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, barra, confere, emPortugues, entrar, falhou, fechar, PORTA, salvar, telaNova, terminar } from './preparar.mjs';

const TEXTO = `CONFIGURATION: set each option

# Reference
USE_FIRST_REF: [auto|true|false]

# House numbers
DOOR_NUMBER: [false]
CAR_GATE_NUMBER: [false]
PEDESTRIAN_GATE_NUMBER: [false]

# Scene cleanup
REMOVE_FOREGROUND_CAR_ELEMENTS: [true]
[REMOVE_MAP_OVERLAYS: true]
SKY_COLOR: [clear blue]

HOW TO READ
- Apply every option set to true: ignore the others.
Obra em [cidade], fachada em [material: pedra].`;
let painel;
const js = (x) => painel.js(x);
const clicar = async (sel, inicio) => {
  const p = await ate(() => js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(inicio)}));if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`), 'achar ' + inicio);
  await painel.clicarEm(...p);
};
const area = "document.querySelector('form textarea')";
const texto = () => js(area + '.value');
const linhas = () => js('[...document.querySelectorAll(".do-campo:not(.titulos)")].map(l=>[...l.querySelectorAll("input")].map(i=>i.value))');
const mudar = async (i, qual, novo) => {
  await js(`(()=>{const e=document.querySelectorAll('.do-campo:not(.titulos)')[${i}].querySelectorAll('input')[${qual}];e.scrollIntoView({block:'center'});e.focus();e.select()})()`);
  await painel.digitar(novo);
  await painel.tecla('Enter', 'Enter', 13);
  await dormir(150);
};
try {
  await abrir();
  await emPortugues();
  const t = await telaNova();
  await entrar(t, 'conta_um');
  await t.js('document.querySelector("[data-testid=mode-tab-image]").click()');
  await ate(async () => (await t.sombra()).some((x) => x.texto === 'Prompts'), 'fileira', 12000);
  await t.clicarSombra('Prompts');
  painel = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel'));
  await ate(() => js('!!document.querySelector(".uso")'), 'lista');

  // Edição: cada variável tem a sua linha, com nome e grupo.
  await clicar('.topo .pilula', 'Novo');
  await ate(() => js(`!!${area}`), 'edição');
  await js(`(()=>{const n=document.querySelector('form input');n.value='Fachada';${area}.value=${JSON.stringify(TEXTO)};${area}.dispatchEvent(new Event('input'))})()`);
  const l = await linhas();
  confere('uma linha por variável, com o nome dela', JSON.stringify(l.map((x) => x[0])) === JSON.stringify(['USE_FIRST_REF', 'DOOR_NUMBER', 'CAR_GATE_NUMBER', 'PEDESTRIAN_GATE_NUMBER', 'REMOVE_FOREGROUND_CAR_ELEMENTS', 'REMOVE_MAP_OVERLAYS', 'SKY_COLOR', 'cidade', 'material']), JSON.stringify(l));
  confere('com o valor de cada uma', JSON.stringify(l.map((x) => x[1])) === JSON.stringify(['auto|true|false', 'false', 'false', 'false', 'true', 'true', 'clear blue', '', 'pedra']));
  confere('separadas pelos títulos do texto', JSON.stringify(await js('[...document.querySelectorAll(".campos .do-grupo")].map(e=>e.textContent)')) === '["Reference","House numbers","Scene cleanup"]');
  await js("document.querySelector('.criar-campo').scrollIntoView({block:'start'})");
  await dormir(200);
  await salvar(painel, 'p-editar');
  await mudar(2, 1, 'true');
  confere('valor inicial muda no texto, só naquela linha', (await texto()) === TEXTO.replace('CAR_GATE_NUMBER: [false]', 'CAR_GATE_NUMBER: [true]'));
  await mudar(6, 0, 'SKY');
  await mudar(5, 0, 'REMOVE_OVERLAYS');
  confere('nome muda no texto', /SKY: \[clear blue\]/.test(await texto()) && /\[REMOVE_OVERLAYS: true\]/.test(await texto()));
  // Editar um valor e clicar direto em outro lugar: o clique não se perde.
  await js(`(()=>{const e=document.querySelectorAll('.do-campo:not(.titulos)')[1].querySelectorAll('input')[1];e.scrollIntoView({block:'center'});e.focus();e.select()})()`);
  await painel.digitar('true');
  const alvo = await js(`(()=>{const r=document.querySelectorAll('.do-campo:not(.titulos)')[3].querySelector('.icone').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await painel.clicarEm(...alvo);
  await dormir(200);
  confere('valor vale mesmo clicando direto em outro botão', /^DOOR_NUMBER: \[true\]$/m.test(await texto()) && /^PEDESTRIAN_GATE_NUMBER: false$/m.test(await texto()), (await texto()).slice(80, 220));
  // Várias linhas viram variáveis de uma vez.
  await js(`(()=>{const a=${area};a.focus();a.value='# Casa\\nDOOR: false\\nHDR: true\\nTexto comum: fica igual';a.dispatchEvent(new Event('input'));a.setSelectionRange(0,a.value.length)})()`);
  await clicar('.criar-campo button', 'Transformar em campo');
  confere('várias linhas viram variáveis de uma vez', (await texto()) === '# Casa\nDOOR: [false]\nHDR: [true]\nTexto comum: fica igual', await texto());
  await painel.manda('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2, commands: ['undo'] });
  await dormir(150);
  confere('Ctrl+Z desfaz', (await texto()) === '# Casa\nDOOR: false\nHDR: true\nTexto comum: fica igual', await texto());

  // Explicação dos campos, nos quatro idiomas.
  confere('explicação começa fechada', await js("document.querySelector('.ajuda').hidden"));
  await js("document.querySelector('.criar-campo .icone').scrollIntoView({block:'start'})");
  await painel.clicar('.criar-campo .icone');
  await js("document.querySelector('.criar-campo').scrollIntoView({block:'start'})");
  await dormir(250);
  confere('o "i" abre a explicação', !(await js("document.querySelector('.ajuda').hidden")) && (await js("document.querySelectorAll('.ajuda .exemplo mark').length")) === 7);
  confere('nada passa da largura', await js("[...document.querySelectorAll('.ajuda *')].every(e=>e.scrollWidth<=e.clientWidth+1||getComputedStyle(e).display==='inline')"));
  await salvar(painel, 'p-ajuda-1');
  await js("document.querySelector('.ajudas article:nth-child(4)').scrollIntoView({block:'start'})");
  await dormir(200);
  await salvar(painel, 'p-ajuda-2');

  // Uso: escolhas viram botões, com o nome da variável ao lado.
  await js(`(()=>{const a=${area};a.value=${JSON.stringify(TEXTO)};a.dispatchEvent(new Event('input'));document.querySelector('form').requestSubmit()})()`);
  await clicar('.uso', 'Fachada');
  await ate(() => js('!!document.querySelector(".uso-aberto")'), 'uso aberto');
  const escolhas = await js('[...document.querySelectorAll(".uso-aberto .escolha")].map(e=>e.ariaLabel+"="+[...e.querySelectorAll("button")].map(b=>(b.ariaPressed==="true"?"*":"")+b.textContent).join(","))');
  confere('cada escolha mostra o nome e já vem marcada', JSON.stringify(escolhas) === JSON.stringify(['USE_FIRST_REF=*auto,true,false', 'DOOR_NUMBER=true,*false', 'CAR_GATE_NUMBER=true,*false', 'PEDESTRIAN_GATE_NUMBER=true,*false', 'REMOVE_FOREGROUND_CAR_ELEMENTS=*true,false', 'REMOVE_MAP_OVERLAYS=*true,false']), JSON.stringify(escolhas));
  confere('os botões de usar ficam à vista', await js('(()=>{document.querySelector("#lista").scrollTop=0;const r=document.querySelector(".uso-aberto>.acoes").getBoundingClientRect();return r.bottom<=innerHeight+1})()'));
  const marca = async (nome, valor) => painel.clicarEm(...(await js(`(()=>{const b=[...[...document.querySelectorAll('.escolha')].find(e=>e.ariaLabel===${JSON.stringify(nome)}).querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(valor)});b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`)));
  await marca('CAR_GATE_NUMBER', 'true');
  await marca('REMOVE_MAP_OVERLAYS', 'false');
  await js('[...document.querySelectorAll(".uso-aberto input")].find(i=>i.placeholder==="cidade").focus()');
  await painel.digitar('Porto');
  await clicar('.uso-aberto button', 'Us');
  const pronto = TEXTO.replace('[auto|true|false]', 'auto').replace('CAR_GATE_NUMBER: [false]', 'CAR_GATE_NUMBER: true').replace('[REMOVE_MAP_OVERLAYS: true]', 'REMOVE_MAP_OVERLAYS: false').replace('[cidade]', 'Porto').replace('[material: pedra]', 'pedra').replace(/\[([^\]]*)\]/g, '$1');
  // O campo simulado conta em dobro as linhas em branco.
  const noSite = async () => (await t.js('ctx.prompt')).trim().replace(/\n{2,}/g, '\n\n');
  await ate(async () => (await noSite()) === pronto, 'texto no site', 8000).catch(() => {});
  confere('o prompt chega com nome e valor em cada linha', (await noSite()) === pronto, (await noSite()) === pronto ? '' : await noSite());
  await dormir(600);
  await clicar('.uso', 'Fachada');
  await ate(() => js('!!document.querySelector(".uso-aberto")'), 'uso de novo');
  const marcado = (n) => js(`[...document.querySelectorAll('.escolha')].find(e=>e.ariaLabel===${JSON.stringify(n)}).querySelector('[aria-pressed=true]').textContent`);
  confere('lembra o último valor de cada uma', (await marcado('CAR_GATE_NUMBER')) === 'true' && (await marcado('DOOR_NUMBER')) === 'false');
  await js('document.querySelector(".uso-aberto").scrollIntoView({block:"start"})');
  await dormir(150);
  await salvar(painel, 'p-usar');
  await clicar('.uso-aberto button', 'Valores iniciais');
  await dormir(150);
  confere('"Valores iniciais" volta ao texto', (await marcado('CAR_GATE_NUMBER')) === 'false' && (await marcado('REMOVE_MAP_OVERLAYS')) === 'true');
  await clicar('.uso-aberto button', 'Cancelar');

  // Largura do painel.
  const largura = () => js('innerWidth');
  confere('painel começa com 360 px', (await largura()) === 360, await largura());
  const mouse = (type, x, extra = {}) => painel.manda('Input.dispatchMouseEvent', { type, x, y: 400, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
  await mouse('mousePressed', 3);
  await mouse('mouseMoved', -57);
  await dormir(500);
  await mouse('mouseMoved', -57);
  await dormir(500);
  const larga = await largura();
  await mouse('mouseReleased', 3);
  await dormir(500);
  confere('arrastar a borda alarga o painel', larga >= 420 && larga <= 480, larga);
  await salvar(painel, 'p-largo');
  await js("document.querySelector('#borda').focus()");
  await painel.tecla('ArrowLeft', 'ArrowLeft', 37);
  await dormir(400);
  const maior = await largura();
  confere('a seta do teclado também', maior > (await js('360')) && maior !== larga, maior);
  await painel.tecla('Home', 'Home', 36);
  await dormir(400);
  confere('Home volta à largura automática', (await largura()) === 360, await largura());
  confere('o site não muda a largura do painel', (await t.js('window.__TAURI_INTERNALS__?.invoke("painel_largura",{largura:900,gravar:true}).then(()=>"PASSOU",()=>"negado")')) !== 'PASSOU');
  await barra.clicar('[data-janela=maximizar]');
  await dormir(1200);
  const [tela, grande] = [await barra.js('innerWidth'), await largura()];
  confere('com a janela maximizada, o painel cresce junto', Math.abs(grande - Math.max(360, Math.min(720, tela * 0.21))) <= 2, `${tela} -> ${grande}`);
  await salvar(painel, 'p-maximizado');
  const caixa = await t.js('(()=>{const c=document.querySelector("[data-testid=prompt-panel-shell]");return [c.offsetWidth,c.parentNode.clientWidth,getComputedStyle(c.querySelector("[data-testid=prompt-editor]")).maxHeight,innerHeight]})()');
  confere('a caixa de geração cresce junto', Math.abs(caixa[0] - Math.min(caixa[1], Math.max(960, Math.min(1800, caixa[1] * 0.62)))) <= 2, JSON.stringify(caixa));
  confere('e o campo mostra mais linhas', Math.abs(parseFloat(caixa[2]) - Math.max(160, caixa[3] * 0.22)) <= 2, caixa[2]);
  await clicar('.topo .pilula', 'Novo');
  await js("document.querySelector('.criar-campo .icone').click()");
  await dormir(300);
  await salvar(painel, 'p-ajuda-larga');
  await clicar('form .pilula', 'Cancelar');
  await barra.clicar('[data-janela=maximizar]');
  await dormir(800);

  // Botão de perfil com nome longo: cabe no texto ou termina em "…", nunca passa da borda.
  await js('__TAURI_INTERNALS__.invoke("perfil_salvar",{conta:1,perfil:{id:null,nome:"Melhorar fotos de fachadas (3:2, 4K, High)",modo:"image",modelo:"gemini-nano-banana-3",modelo_nome:"Nano Banana 3",opcoes:{resolution:"4K"},quantidade:1}})');
  const pilula = () => t.manda('DOM.getDocument', { depth: -1, pierce: true }).then(async ({ root }) => {
    let id; const anda = (x) => { if (x.nodeName === 'BUTTON' && x.attributes?.includes('ficha perfil longo')) id = x.backendNodeId; [...(x.shadowRoots || []), ...(x.children || [])].forEach(anda); }; anda(root);
    if (!id) return null;
    const { object } = await t.manda('DOM.resolveNode', { backendNodeId: id });
    const { result } = await t.manda('Runtime.callFunctionOn', { objectId: object.objectId, returnByValue: true, functionDeclaration: 'function(){const s=getComputedStyle(this),r=document.createRange();r.selectNodeContents(this);return {l:this.offsetWidth,texto:r.getBoundingClientRect().width,corta:s.textOverflow+s.overflowX,dica:this.title,lista:this.parentNode.clientWidth}}' });
    return result.value;
  });
  const b = await ate(pilula, 'perfil de nome longo');
  confere('perfil de nome longo não vaza do botão', b.corta === 'ellipsishidden' && b.l <= b.lista && (b.l >= b.texto || b.l >= 140), JSON.stringify(b));
  confere('a dica traz o nome inteiro', b.dica.startsWith('Melhorar fotos de fachadas (3:2, 4K, High)'), b.dica);
  await dormir(200);
  await salvar(t, 'p-perfil-longo');
  // Idioma: o site acompanha o do app, sem perder o que está no campo.
  const definir = (valor) => barra.js(`__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"${valor}"})`);
  const lingua = () => t.js('navigator.language+" "+navigator.languages.join()+" "+(window.marca||"nova")');
  confere('o site abre no idioma do app', (await t.js('navigator.language')) === 'pt-BR', await lingua());
  await t.js('window.marca="mesma"');
  await definir('es');
  await dormir(1500);
  confere('com texto no campo, não recarrega e avisa', (await lingua()) === 'es es mesma' && (await t.sombra()).some((x) => x.texto.startsWith('PicsArt cambiará de idioma')), await lingua());
  await salvar(t, 'p-idioma');
  await barra.js('__TAURI_INTERNALS__.invoke("navegar",{acao:"recarregar"})');
  const recarregou = () => ate(() => t.js('!window.marca&&document.readyState==="complete"').catch(() => false), 'recarregar', 10000).then(() => true, () => false);
  await recarregou();
  confere('ao recarregar, o site vem no idioma novo', (await lingua()) === 'es es nova', await lingua());
  confere('já na primeira linha do site', (await t.js('window.primeiraLingua')) === 'es', await t.js('window.primeiraLingua'));
  await ate(() => t.js('!!ctx.prompt.trim()'), 'texto reposto depois de recarregar', 15000);
  await dormir(1500);
  await t.js('E.innerText="";leu()');
  await t.js('window.marca="mesma"');
  await definir('en');
  confere('sem nada em andamento, o site já troca', (await recarregou()) && (await lingua()) === 'en en nova' && (await t.js('window.primeiraLingua')) === 'en', await lingua() + ' ' + await t.js('window.primeiraLingua'));
  // Página que abriu no idioma errado: a conferência do fim da abertura recarrega uma vez. A corrida de verdade está em `idioma.mjs`.
  await t.js('window.marca="mesma";location.href=location.href.split("#")[0]+"?nova=1"').catch(() => {});
  await ate(() => t.js('!window.marca&&performance.getEntriesByType("navigation")[0].type==="navigate"&&document.readyState==="complete"&&!!window.__multiPicsart&&!document.querySelector("[data-mp-carregando]")'), 'página nova');
  await dormir(1500);
  const perdida = async (troca = '') => { await t.js(`window.marca="mesma";${troca}__multiPicsart.linguaCerta()`).catch(() => {}); return ate(() => t.js('!window.marca&&document.readyState==="complete"'), 'recarga', 4000).then(() => true, () => false); };
  await t.js('E.innerText="";leu()');
  confere('idioma trocado durante a abertura: o site recarrega', await perdida('__multiPicsart.lingua("es");'), await lingua());
  await ate(() => t.js('!!window.__multiPicsart&&!document.querySelector("[data-mp-carregando]")'), 'depois da recarga');
  confere('e, no idioma certo, não recarrega', !(await perdida()), await lingua());
  await definir('sistema');
  await dormir(2500);
  confere('"Automático" volta ao idioma do PC', (await t.js('navigator.language')) === (await barra.js('navigator.language')), await lingua());
  // Com a conta logada, o site real lê primeiro os cookies dele. O app muda só a leitura.
  await t.js("document.cookie='language=es; path=/';document.cookie='currentLanguage=es; path=/';document.cookie='outra=language; path=/'");
  const lidos = () => t.js('document.cookie.split("; ").sort().join(" ")');
  const guardados = async () => (await t.manda('Network.getCookies')).cookies.map((c) => c.name + '=' + c.value).sort().join(' ');
  confere('"Automático" deixa o idioma da conta', (await lidos()).includes('currentLanguage=es language=es outra=language'), await lidos());
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-PT"})');
  await ate(async () => (await t.js('navigator.language')) === 'pt-PT', 'pt-PT');
  confere('com a conta em outro idioma, o site lê o do app', (await lidos()).includes('currentLanguage=pt language=pt outra=language'), await lidos());
  confere('e nenhum cookie do site é gravado', (await guardados()).includes('currentLanguage=es language=es outra=language'), await guardados());
  // Sobre, com os avisos.
  await definir('pt-BR');
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('!document.querySelector("#painel").hidden'), 'configurações');
  await barra.js('[...document.querySelectorAll("#categorias button")].at(-1).click()');
  await ate(() => barra.js('document.querySelectorAll(".avisos > div").length===3'), 'avisos do Sobre');
  await dormir(300);
  await salvar(barra, 'p-sobre');
  confere('sem erros nas telas', ![...barra.erros, ...t.erros, ...painel.erros].length, [...barra.erros, ...t.erros, ...painel.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); if (painel) await salvar(painel, 'falha-painel').catch(() => {}); } finally { terminar(); }
