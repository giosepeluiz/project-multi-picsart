// Perfis, prompts, última configuração e histórico, de ponta a ponta contra o site simulado.
// Uso: node geracao.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, app, aqui, aviso, barra, categoria, confere, emPortugues, entrar, falhou, fechar, PORTA, saida, salvar, telaNova, terminar } from './preparar.mjs';

let painel;
const abrirPainel = async () => { painel = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('painel.html')), 'painel')); await ate(() => painel.js('!!document.querySelector("#itens, form")'), 'painel desenhado'); return painel; };
const estado = (t) => t.js('({modo,modelo,...ctx})');
const tem = (e, x) => Object.entries(x).every(([k, v]) => e[k] === v);
const espera = async (t, x, nome, ms = 9000) => { try { await ate(async () => tem(await estado(t), x), nome, ms); confere(nome, true); } catch { confere(nome, false, JSON.stringify(await estado(t))); } };
const clicarTexto = async (t, seletor, texto, jeito = 'clicarEm') => {
  const p = await ate(() => t.js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(seletor)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(texto)}));if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`), 'botão ' + texto);
  await t[jeito](...p);
};
const preencher = async (t, sel, v) => { await t.clicar(sel); await t.js(`document.querySelector(${JSON.stringify(sel)}).select()`); await t.digitar(v); };
const pronto = (t) => ate(async () => (await t.sombra()).some((x) => x.texto === 'Padrão'), 'fileira', 12000);
const usos = () => painel.js('document.querySelectorAll(".uso").length');

try {
  await abrir();
  const t1 = await telaNova();
  await emPortugues();
  await entrar(t1, 'conta_um');
  await dormir(2500);
  confere('conta nova não mexe no site', (await estado(t1)).modo === 'video');
  confere('no modo vídeo, perfis de imagem não aparecem', !(await t1.sombra()).some((x) => x.texto === 'Padrão'));
  await t1.clicar('[data-testid=mode-tab-image]');
  await pronto(t1);
  confere('quatro perfis de fábrica', (await t1.sombra()).filter((x) => ['Padrão', 'Máxima 8K', 'Rápido', 'Sem fundo'].includes(x.texto)).length === 4);

  // Perfis.
  const ini = Date.now();
  await t1.clicarSombra('Padrão');
  await aviso(t1, 'Perfil Padrão aplicado');
  console.log('      aplicar perfil:', Date.now() - ini, 'ms');
  await espera(t1, { modelo: 'gemini-nano-banana-3', resolution: '4K', aspectRatio: 'auto', thinkingLevel: 'high', background: 'opaque', count: 1 }, 'Padrão aplicado inteiro');
  confere('janelas do site ficaram fechadas', await t1.js('!janela && document.adoptedStyleSheets.length === 2'));
  await salvar(t1, 'g-fileira');
  await t1.tecla('3', 'Digit3', 51, 1);
  await espera(t1, { modelo: 'gemini-3.1-flash-image', resolution: '1K', aspectRatio: '1:1', thinkingLevel: 'minimal' }, 'Alt+3 aplica o Rápido');
  await dormir(600);
  await t1.js('ctx={...ctx,resolution:"2K"};desenha()');
  await ate(async () => (await t1.sombra()).some((x) => x.texto === 'Voltar ao perfil'), 'alterado');
  await salvar(t1, 'g-alterado');
  await t1.clicarSombra('Voltar ao perfil');
  await espera(t1, { resolution: '1K' }, 'mudou: Voltar ao perfil repõe');
  await dormir(500);
  await t1.js('ctx={...ctx,resolution:"2K",count:2};desenha()');
  await ate(async () => (await t1.sombra()).some((x) => x.texto === 'Atualizar'), 'atualizar');
  await t1.clicarSombra('Atualizar');
  await aviso(t1, 'Perfil Rápido atualizado');

  // Painel: modelo fora da lista curta, salvo com nome próprio.
  await t1.js('trocar("raro-v4");ctx={...ctx,resolution:"2K",aspectRatio:"1:1",count:3};desenha()');
  await dormir(700);
  await t1.tecla('ArrowUp', 'ArrowUp', 38, 2);
  await abrirPainel();
  confere('Ctrl+↑ abre os prompts', (await usos()) === 3);
  confere('site encolhe ao lado do painel', (await t1.js('innerWidth')) === 920);
  await salvar(painel, 'g-prompts');
  await clicarTexto(painel, '#abas button', 'Perfis');
  await clicarTexto(painel, '.pilula', 'Salvar a configuração atual');
  await painel.digitar('Meu <b>raro</b>');
  await salvar(painel, 'g-novo-perfil');
  await clicarTexto(painel, 'form button', 'Salvar');
  await ate(() => painel.js('[...document.querySelectorAll(".uso b")].some(b=>b.textContent==="Meu <b>raro</b>")'), 'perfil salvo');
  await salvar(painel, 'g-perfis');
  await clicarTexto(painel, '.uso', 'Padrão');
  await espera(t1, { modelo: 'gemini-nano-banana-3', resolution: '4K', count: 1 }, 'perfil usado pelo painel');
  await dormir(500);
  await clicarTexto(painel, '.uso', 'Meu');
  await espera(t1, { modelo: 'raro-v4', resolution: '2K', aspectRatio: '1:1', count: 3 }, 'modelo fora da lista curta é achado pela busca');
  await dormir(500);

  // Prompts com campos.
  await clicarTexto(painel, '#abas button', 'Prompts');
  await clicarTexto(painel, '.uso', 'Bancada realista');
  await preencher(painel, '.uso-aberto input', 'mármore [x]');
  await painel.js('document.querySelectorAll(".uso-aberto input")[1].focus()');
  await painel.digitar('tarde');
  await salvar(painel, 'g-campos');
  await clicarTexto(painel, '.uso-aberto button', 'Usar este prompt');
  await espera(t1, { modelo: 'gemini-nano-banana-3', resolution: '4K', prompt: 'Bancada em mármore [x], luz tarde, foto realista com texturas nítidas' }, 'prompt aplica o perfil ligado e os campos');
  await dormir(700);
  await clicarTexto(painel, '.uso', 'Folha de adesivos');
  await preencher(painel, '.uso-aberto input', 'gatos');
  confere('campo já com texto: pergunta', await painel.js('document.querySelector(".uso-aberto").innerText.includes("Já há texto no campo")'));
  await clicarTexto(painel, '.uso-aberto button', 'Juntar');
  await ate(async () => /nítidas\s+Folha de adesivos de gatos/.test((await estado(t1)).prompt), 'juntar no fim');
  confere('juntar no fim', true);
  await dormir(500);
  await clicarTexto(painel, '.uso', 'Bancada realista');
  confere('lembra o último valor', (await painel.js('document.querySelector(".uso-aberto input").value')) === 'mármore [x]');
  await painel.tecla('Escape', 'Escape', 27);

  // Prompt novo, com categoria, favorito, exclusão e desfazer.
  await clicarTexto(painel, '.topo .pilula', 'Novo a partir do atual');
  confere('novo prompt traz o texto do campo', await painel.js('document.querySelector("textarea").value.includes("gatos")'));
  await preencher(painel, 'form input', 'Meu prompt');
  await preencher(painel, 'textarea', 'linha um ação\nlinha dois');
  await preencher(painel, 'input[list=lista-categorias]', 'Clientes');
  await salvar(painel, 'g-editar');
  await clicarTexto(painel, 'form button', 'Salvar');
  await ate(() => painel.js('[...document.querySelectorAll(".ficha")].some(b=>b.textContent==="Clientes")'), 'categoria');
  await clicarTexto(painel, '.ficha', 'Clientes');
  confere('categoria filtra', (await usos()) === 1);
  await clicarTexto(painel, '.uso', 'Meu prompt');
  await clicarTexto(painel, '.uso-aberto button', 'Substituir');
  await espera(t1, { prompt: 'linha um ação\nlinha dois' }, 'várias linhas e acentos entram inteiros');
  await dormir(500);
  await painel.clicar('.lado [title="Marcar como favorito"]');
  await dormir(300);
  await clicarTexto(painel, '.ficha', 'Todas');
  await ate(() => painel.js('document.querySelector(".uso b").textContent==="Meu prompt"'), 'favorito primeiro');
  confere('favorito vai para o topo', true);
  await painel.clicar('.lado [title=Editar]');
  await clicarTexto(painel, '.acoes button', 'Excluir', 'segurarEm');
  confere('excluir some na hora', (await usos()) === 3);
  await clicarTexto(painel, '#recado button', 'Desfazer');
  confere('desfazer traz de volta', (await usos()) === 4);

  // Histórico: só com clique da pessoa.
  await t1.js('document.querySelector("[data-testid=generate-button]").click()');
  await t1.clicar('[data-testid=generate-button]');
  await clicarTexto(painel, '#abas button', 'Histórico');
  await ate(usos, 'histórico');
  await dormir(300);
  confere('histórico guarda só o clique da pessoa', (await usos()) === 1 && (await painel.js('document.querySelector(".uso").innerText.includes("linha um ação")')));
  await salvar(painel, 'g-historico');
  await t1.js('ctx={...ctx,resolution:"1K"};E.textContent="outro";leu()');
  await dormir(600);
  await clicarTexto(painel, '.uso', 'linha um');
  await espera(t1, { resolution: '4K', prompt: 'linha um ação\nlinha dois' }, 'usar do histórico repõe texto e configuração');
  confere('o app nunca clicou em Generate', JSON.stringify(await t1.js('gerados')) === '[false,true]');

  // Falhas de propósito.
  await dormir(500);
  await t1.js('delete MODELOS["gemini-nano-banana-3"][2].background;ctx={...ctx,background:undefined};desenha()');
  await t1.tecla('4', 'Digit4', 52, 1);
  await aviso(t1, 'Aplicado, menos algumas opções');
  confere('opção que não existe é avisada', (await t1.sombra()).some((x) => x.texto.includes('Fundo: transparent')));
  await salvar(t1, 'g-parte');
  await t1.js('trocar("raro-v4");delete MODELOS["gemini-3.1-flash-image"];desenha()');
  await dormir(500);
  await t1.tecla('3', 'Digit3', 51, 1);
  await aviso(t1, 'O modelo Nano Banana 2 não está no site');
  confere('modelo que saiu do site: avisa e não troca', (await estado(t1)).modelo === 'raro-v4');
  await dormir(500);
  await t1.tecla('2', 'Digit2', 50, 1);
  await t1.clicarEm(5, 700);
  await aviso(t1, 'Parei porque você mexeu');
  confere('clique da pessoa no meio: para e avisa', true);

  // Permissões.
  for (const c of ['painel', 'perfil_salvar', 'prompt_salvar', 'item_excluir', 'historico', 'exportar', 'importar']) confere('site não pode chamar ' + c, (await t1.js(`__TAURI_INTERNALS__.invoke("${c}",{conta:1,id:1,tipo:"perfis",busca:"",antes:null}).then(()=>"CHAMOU",()=>"negado")`)) === 'negado');
  confere('painel não pode chamar remover', (await painel.js('__TAURI_INTERNALS__.invoke("remover",{id:1}).then(()=>"CHAMOU",()=>"negado")')) === 'negado');
  confere('configuração estranha é recusada', (await t1.js('__TAURI_INTERNALS__.invoke("geracao_ultima",{config:{modelo:"a\\"]",opcoes:{},quantidade:1},texto:"",perfilId:null}).then(()=>"ACEITOU",e=>e)')) === 'config');

  // Segunda conta: tudo separado. Copiar leva o prompt.
  await t1.js('janela="";trocar("gemini-nano-banana-3");ctx={...ctx,resolution:"8K",aspectRatio:"3:4",thinkingLevel:"medium",count:2};E.textContent="texto que volta";leu()');
  await dormir(800);
  await barra.clicar('#adicionar');
  const t2 = await telaNova();
  await ate(async () => (await usos()) === 0, 'histórico da conta 2');
  confere('histórico não passa para a outra conta', true);
  await clicarTexto(painel, '#abas button', 'Prompts');
  confere('conta 2 tem só os de fábrica', (await usos()) === 3);
  await painel.tecla('1', 'Digit1', 49, 2);
  await ate(async () => (await usos()) === 4, 'volta à conta 1');
  await painel.js('(()=>{const s=document.querySelector("#pe select");s.value="2";s.dispatchEvent(new Event("change"))})()');
  await ate(() => painel.js('document.querySelector("#recado").textContent.startsWith("Copiado para")'), 'copiar');
  await painel.tecla('2', 'Digit2', 50, 2);
  await ate(async () => (await usos()) === 4 && painel.js('[...document.querySelectorAll(".uso b")].some(b=>b.textContent==="Meu prompt")'), 'prompt copiado');
  confere('copiar para outra conta não duplica os iguais', true);
  await painel.tecla('1', 'Digit1', 49, 2);
  await dormir(500);
  confere('trocar de conta não perde nada', tem(await estado(t1), { resolution: '8K', prompt: 'texto que volta' }));

  // Recarregar e reabrir.
  await barra.clicar('[data-navegar=recarregar]');
  await dormir(1200);
  await espera(t1, { modo: 'image', modelo: 'gemini-nano-banana-3', resolution: '8K', aspectRatio: '3:4', thinkingLevel: 'medium', count: 2, prompt: 'texto que volta' }, 'recarregar repõe configuração e texto', 12000);
  await painel.clicar('#fechar');
  await ate(async () => (await t1.js('innerWidth')) === 1280, 'painel fechado');
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('innerHeight>300'), 'config');
  await categoria('Seus dados');
  await salvar(barra, 'g-dados');
  // Exportar e importar pelas janelas do Windows, com arquivo bom e com arquivo estragado.
  const arquivo = path.join(saida, 'perfis ção.json');
  const janela = (alvo) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(aqui, 'salvar.ps1'), String(app.pid), alvo], { encoding: 'latin1' });
  const recado = (inicio) => ate(() => barra.js(`document.querySelector("#recado").textContent.startsWith(${JSON.stringify(inicio)})`), inicio, 12000);
  await clicarTexto(barra, '.linha .pilula', 'Exportar');
  janela(arquivo);
  await recado('Arquivo salvo');
  const lido = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  confere('exportar leva as duas contas e o histórico, sem sessão', lido.contas.length === 2 && lido.contas[0].prompts.some((p) => p.titulo === 'Meu prompt') && Array.isArray(lido.contas[0].historico) && !/"(cookie|ultima|perfil|sincroniaCertificado|nome_no_site)"/.test(JSON.stringify(lido)), Object.keys(lido.preferencias).join());
  lido.contas[0].prompts.push({ titulo: 'Veio do arquivo', texto: 'oi [x]' });
  fs.writeFileSync(arquivo, JSON.stringify(lido));
  await barra.clicar('#escolher-arquivo');
  janela(arquivo);
  await ate(() => barra.js('!!document.querySelector("#importar-ja")'), 'resumo do arquivo', 12000);
  confere('importar mostra antes o que o arquivo tem', await barra.js('/^Contas: 2 · Perfis: \\d+ · Prompts: \\d+/.test(document.querySelector(".escolhido > p").textContent)'));
  await salvar(barra, 'g-importar');
  await barra.clicar('#importar-ja');
  await recado('Pronto. Contas que receberam dados: 2');
  confere('importar acrescenta', await barra.js('!document.querySelector(".escolhido")'));
  fs.writeFileSync(arquivo, '{"formato":"multi-picsart"');
  await barra.clicar('#escolher-arquivo');
  janela(arquivo);
  await recado('Este arquivo não é');
  confere('arquivo estragado é recusado', true);
  await categoria('Contas');
  await barra.clicar('#corpo .linha:nth-of-type(2) > .pilula:last-child');
  await salvar(barra, 'g-remover');
  const erros = [barra, painel, t1, t2].flatMap((x) => x.erros);
  confere('sem erros de script', !erros.length, erros.join(' | '));
  await fechar();
  await abrir();
  const de = await telaNova();
  await espera(de, { modo: 'image', resolution: '8K', aspectRatio: '3:4', thinkingLevel: 'medium', count: 2, prompt: 'texto que volta' }, 'fechar e abrir repõe configuração e texto', 12000);
  // Sempre no perfil escolhido.
  await dormir(500);
  await de.tecla('ArrowUp', 'ArrowUp', 38, 2);
  await abrirPainel();
  confere('importado sem duplicar', (await usos()) === 5);
  await clicarTexto(painel, '#abas button', 'Perfis');
  await ate(() => painel.js('!!document.querySelector("#inicio")'), 'escolha do início');
  await painel.js('(()=>{const s=document.querySelector("#inicio");s.selectedIndex=1;s.dispatchEvent(new Event("change"))})()');
  await dormir(300);
  await barra.clicar('[data-navegar=recarregar]');
  await dormir(1200);
  await espera(de, { resolution: '4K', aspectRatio: 'auto', thinkingLevel: 'high', count: 1 }, 'sempre no perfil escolhido', 12000);
  await fechar();
} catch (e) { falhou(e.message); if (painel) console.log(await painel.js('location.href + document.body.innerText'), painel.erros); if (painel) await salvar(painel, 'falha-painel').catch(() => {}); } finally { terminar(); }
