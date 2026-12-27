// Salvar prompt e modelo a partir da foto aberta. Uso: node foto.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, aviso, barra, confere, emPortugues, entrar, falhou, fechar, PORTA, salvar, telaNova, terminar } from './preparar.mjs';

let painel;
const clicarTexto = async (sel, inicio) => {
  const p = await ate(() => painel.js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(inicio)}));if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`), 'achar ' + inicio);
  await painel.clicarEm(...p);
};
const valor = (sel) => painel.js(`document.querySelector(${JSON.stringify(sel)}).value`);
try {
  await abrir();
  await emPortugues();
  const t = await telaNova();
  await entrar(t, 'conta_um');
  // Os botões só com ícone não têm texto: acha pelo rótulo.
  const salvarFoto = async () => {
    const { root } = await t.manda('DOM.getDocument', { depth: -1, pierce: true });
    let id;
    const anda = (x) => { if (x.attributes?.includes('Salvar prompt e modelo') && x.nodeName === 'BUTTON') id = x.nodeId; [...(x.shadowRoots || []), ...(x.children || [])].forEach(anda); };
    anda(root);
    if (!id) return null;
    const { model: { content: c } } = await t.manda('DOM.getBoxModel', { nodeId: id }).catch(() => ({ model: { content: [] } }));
    return c.length ? { x: c[0], y: c[1], l: c[2] - c[0], centro: [(c[0] + c[4]) / 2, (c[1] + c[5]) / 2] } : null;
  };
  for (const versao of ['current', 'rail']) {
    await t.js("document.querySelector('#fundo')?.remove()");
    await t.js(`versao='${versao}'`);
    // Com a internet lenta, o painel abre antes da foto: os botões têm de vir assim mesmo.
    await t.manda('Network.enable');
    await t.manda('Network.emulateNetworkConditions', { offline: false, latency: 1200, downloadThroughput: -1, uploadThroughput: -1 });
    await t.clicar('#g-grande');
    const b = await ate(salvarFoto, 'botão de salvar');
    await t.manda('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const copia = await t.js('(()=>{const r=document.querySelector("[data-testid=prompt-copy]").getBoundingClientRect();return {x:r.x,y:r.y+r.height/2}})()');
    confere(`${versao}: ao lado do copiar prompt`, copia.x - (b.x + b.l) >= 0 && copia.x - (b.x + b.l) < 16 && Math.abs(copia.y - b.centro[1]) < 10, JSON.stringify([b, copia]));
    await dormir(300);
    await salvar(t, 's-foto-' + versao);
  }
  await t.clicarEm(...(await salvarFoto()).centro);
  painel = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel'));
  await ate(() => painel.js('!!document.querySelector("form textarea")'), 'edição aberta');
  confere('traz o prompt inteiro', (await valor('textarea')) === 'Uma xícara de café\nluz da manhã');
  confere('oferece criar o perfil da foto', await painel.js('document.querySelector("form select").selectedOptions[0].textContent.startsWith("Criar perfil: Nano Banana 3 · 8K · 3:4")'), await painel.js('document.querySelector("form select").selectedOptions[0].textContent'));
  const guarda = () => painel.js('document.querySelector("#guardar-config").ariaChecked');
  confere('guardar o modelo e as configurações já vem ligado', (await guarda()) === 'true');
  await salvar(painel, 's-painel');
  await painel.js('document.querySelector("form input").select()');
  await painel.digitar('Xícara');
  await clicarTexto('form button', 'Salvar');
  await ate(() => painel.js('[...document.querySelectorAll(".uso")].some(b=>b.innerText.startsWith("Xícara")&&b.innerText.includes("Nano Banana 3 · 8K"))'), 'prompt com perfil');
  confere('prompt salvo com o perfil ligado', true);
  const perfis = async () => (await painel.js('__TAURI_INTERNALS__.invoke("painel")')).perfis;
  const novo = (await perfis()).at(-1);
  confere('perfil tem modelo e opções, sem códigos do site', novo.modelo === 'gemini-nano-banana-3' && JSON.stringify(Object.entries(novo.opcoes).sort()) === '[["aspectRatio","3:4"],["resolution","8K"]]', JSON.stringify(novo));
  const n = (await perfis()).length;
  await t.clicarEm(...(await ate(salvarFoto, 'botão')).centro);
  await ate(() => painel.js('!!document.querySelector("form textarea")'), 'edição de novo');
  confere('perfil igual é reaproveitado', await painel.js('document.querySelector("form select").selectedOptions[0].textContent.startsWith("Nano Banana 3 · 8K")'));
  await clicarTexto('form button', 'Cancelar');
  confere('cancelar não grava nada', (await perfis()).length === n);
  // Só o texto, com a configuração desligada.
  await t.clicarEm(...(await ate(salvarFoto, 'botão')).centro);
  await ate(() => painel.js('!!document.querySelector("form textarea")'), 'edição mais uma vez');
  await painel.clicar('#guardar-config');
  confere('desligado, a lista de perfis some', (await guarda()) === 'false' && await painel.js('!document.querySelector("form select").offsetHeight'));
  await salvar(painel, 's-sem-config');
  await painel.js('document.querySelector("form input").select()');
  await painel.digitar('Texto puro');
  await clicarTexto('form button', 'Salvar');
  const puro = await ate(() => painel.js('__TAURI_INTERNALS__.invoke("painel").then(x=>x.prompts.find(p=>p.titulo==="Texto puro"))'), 'prompt só com texto');
  confere('salva só o texto, sem criar perfil', puro.perfil_id === null && (await perfis()).length === n, JSON.stringify(puro));
  // Usar o prompt salvo repõe tudo no campo de geração.
  await t.js('document.querySelector("[data-testid=panel-close]").click()');
  await clicarTexto('.uso', 'Xícara');
  await ate(() => t.js('ctx.prompt.includes("Uma xícara")&&ctx.resolution==="8K"&&ctx.aspectRatio==="3:4"&&modelo==="gemini-nano-banana-3"'), 'tudo reposto', 8000);
  confere('usar repõe prompt, modelo e opções', true);
  // Transformar um trecho em campo, dar nome e deixar um texto inicial.
  await painel.clicar('.lado [title=Editar]');
  const area = "document.querySelector('form textarea')";
  await ate(() => painel.js(`!!${area}`), 'edição');
  const alvo = await painel.js("document.querySelector('form input').value");
  confere('edita o prompt salvo', !!alvo, alvo);
  await painel.js(`(()=>{const a=${area};a.focus();a.value='';a.setRangeText('Foto de uma xícara azul, luz da manhã');a.dispatchEvent(new Event('input'));a.setSelectionRange(12,23)})()`);
  await clicarTexto('.criar-campo button', 'Transformar em campo');
  confere('trecho vira campo, com o texto como valor inicial', (await valor('form textarea')) === 'Foto de uma [xícara azul], luz da manhã' && (await valor('.do-campo:not(.titulos) input:nth-child(2)')) === 'xícara azul', await valor('form textarea'));
  await painel.digitar('objeto');
  await painel.tecla('Enter', 'Enter', 13);
  await ate(async () => (await valor('form textarea')) === 'Foto de uma [objeto], luz da manhã', 'campo renomeado');
  confere('renomear o campo troca no texto e guarda o valor inicial', (await valor('.do-campo:not(.titulos) input:nth-child(2)')) === 'xícara azul');
  await salvar(painel, 's-campo');
  await painel.js(`(()=>{const a=${area};a.setSelectionRange(a.value.length-12,a.value.length)})()`);
  await clicarTexto('.criar-campo button', 'Transformar em campo');
  await ate(() => painel.js('document.querySelectorAll(".do-campo:not(.titulos)").length===2'), 'segundo campo');
  await painel.clicar('.do-campo:last-child .icone');
  await ate(async () => (await valor('form textarea')) === 'Foto de uma [objeto], luz da manhã', 'campo volta a ser texto');
  confere('campo volta a ser texto', true);
  await clicarTexto('form button', 'Salvar');
  await ate(() => painel.js('!!document.querySelector(".uso mark")'), 'campo marcado na lista');
  await salvar(painel, 's-lista');
  // O texto do campo leva um instante para ser gravado: é ele que faz o painel perguntar se substitui.
  const inicio = Date.now();
  await ate(() => painel.js('__TAURI_INTERNALS__.invoke("painel").then(x=>x.ultima?.texto.includes("Uma xícara"))'), 'texto do campo gravado', 8000);
  confere('texto do campo gravado', true, `${Date.now() - inicio} ms depois`);
  await dormir(100);
  await clicarTexto('.uso', alvo);
  confere('ao usar, o campo já vem com o texto inicial', (await ate(() => valor('.uso-aberto input').catch(() => null), 'campo')) === 'xícara azul');
  await dormir(200);
  await salvar(painel, 's-usar');
  await painel.js('document.querySelector(".uso-aberto input").focus()');
  await painel.digitar('caneca verde');
  await clicarTexto('.uso-aberto button', 'Substituir');
  await ate(() => t.js('ctx.prompt==="Foto de uma caneca verde, luz da manhã"'), 'prompt completado', 8000);
  confere('completa e troca só o campo', true);
  await dormir(600);
  // Foto sem a ficha: ainda dá para salvar o texto que aparece no painel.
  await t.clicar('#g-alfa');
  await dormir(400);
  await t.clicarEm(...(await ate(salvarFoto, 'botão')).centro);
  await ate(() => painel.js('document.querySelector("form textarea")?.value.startsWith("Uma xicara de cafe sobre")'), 'texto do painel');
  confere('sem ficha: só o texto, sem perfil', (await guarda()) === 'false');
  confere('painel não alcança o que é do site', (await painel.js('__TAURI_INTERNALS__.invoke("foto_salvar",{texto:"x",config:null}).then(()=>"PASSOU",()=>"negado")')) === 'negado');
  confere('sem erros nas telas', ![...barra.erros, ...t.erros, ...painel.erros].length, [...barra.erros, ...t.erros, ...painel.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); if (painel) await salvar(painel, 'falha-painel').catch(() => {}); } finally { terminar(); }
