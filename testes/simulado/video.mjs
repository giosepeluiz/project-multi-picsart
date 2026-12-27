// Modo Vídeo de ponta a ponta: perfis, blocos escolhidos, última configuração, histórico e o painel de um vídeo.
// Uso: node video.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, porDica, telas } from './cdp.mjs';
import { abrir, aviso, barra, confere, doServidor, emPortugues, entrar, falhou, fechar, PORTA, saida, salvar, telaNova, terminar } from './preparar.mjs';

let painel, t;
const T = (id) => `[data-testid=${id}]`;
const estado = () => t.js('({modo,modelo,...ctx})');
const espera = async (x, nome, ms = 9000) => { const ok = await ate(async () => { const e = await estado(); return Object.entries(x).every(([k, v]) => e[k] === v); }, nome, ms).catch(() => false); confere(nome, ok, ok ? '' : JSON.stringify(await estado())); };
const clicarTexto = async (seletor, texto) => {
  const p = await ate(() => painel.js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(seletor)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(texto)}));if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return [r.x+Math.min(r.width/2,60),r.y+r.height/2]})()`), 'botão ' + texto);
  await painel.clicarEm(...p);
};
const naPagina = async (texto) => (await t.sombra()).some((x) => x.texto === texto);
const barraDeBaixo = () => painel.js('document.querySelector("#escolhidos")?.innerText.trim()??""');
const alertas = () => painel.js('[...document.querySelectorAll(".alerta p")].map(x=>x.innerText)');
const prompt = async () => (await estado()).prompt;
const FABRICA = JSON.parse(fs.readFileSync('src-tauri/fabrica.json', 'utf8')).blocos;
const bloco = (mini) => { const b = FABRICA.find((x) => x.mini === mini); return { nome: [b.nome].flat()[0], texto: b.texto, video: b.texto.split(', ').map((f) => b.video?.find(([de]) => de === f)?.[1] ?? f).join(', ') }; };
const igual = async (texto, nome) => { const ok = await ate(async () => (await prompt()) === texto, nome, 6000).catch(() => false); confere(nome, ok, ok ? '' : await prompt()); };

try {
  await abrir();
  t = await telaNova();
  await emPortugues();
  await entrar(t, 'conta_um');
  await dormir(1500);

  // ---------- Perfis ----------
  await t.js("trocar('seedance-2.5');ctx={...ctx,resolution:'1080p',aspectRatio:'9:16',duration:8,generateAudio:false,colorDepth:'10'};desenha()");
  await dormir(800);
  await t.tecla('ArrowUp', 'ArrowUp', 38, 2);
  painel = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel'));
  await ate(() => painel.js('!!document.querySelector("#itens")'), 'painel desenhado');
  await clicarTexto('#abas button', 'Perfis');
  await clicarTexto('.pilula', 'Salvar a configuração atual');
  await painel.digitar('Filme');
  await clicarTexto('form button', 'Salvar');
  const resumo = await ate(() => painel.js('[...document.querySelectorAll(".uso")].find(b=>b.innerText.startsWith("Filme"))?.querySelector(".trecho").innerText'), 'perfil salvo');
  confere('perfil de vídeo mostra o que importa', ['Vídeo', 'Seedance 2.5', '8 s', 'sem áudio', '1080p'].every((x) => resumo.includes(x)) && !/true|false|auto/.test(resumo), resumo);
  await salvar(painel, 'v-perfis');
  confere('na página, só os perfis de vídeo', await ate(() => naPagina('Filme'), 'fileira', 5000).catch(() => false) && !(await naPagina('Padrão')));
  await t.js("ctx={...ctx,resolution:'720p',aspectRatio:'16:9',duration:15,generateAudio:true,colorDepth:'8'};desenha();T('spec-draft').click()");
  await ate(async () => (await estado()).draft === true, 'rascunho ligado');
  await dormir(500);
  await salvar(t, 'v-fileira');
  await t.clicarSombra('Filme');
  await espera({ modo: 'video', modelo: 'seedance-2.5', draft: false, resolution: '1080p', aspectRatio: '9:16', duration: 8, generateAudio: false, colorDepth: '10' }, 'perfil de vídeo aplicado inteiro');
  confere('sem reclamar da quantidade', !(await t.sombra()).some((x) => x.texto.includes('menos algumas')));
  // Duração em botões, noutro modelo.
  await t.js("trocar('veo-3.1');ctx={...ctx,duration:6,generateAudio:true,resolution:'1080p'};desenha()");
  await dormir(700);
  await clicarTexto('.pilula', 'Salvar a configuração atual');
  await painel.digitar('Veo');
  await clicarTexto('form button', 'Salvar');
  await ate(() => naPagina('Veo'), 'segundo perfil');
  await clicarTexto('.uso', 'Padrão');
  await espera({ modo: 'image', modelo: 'gemini-nano-banana-3', resolution: '4K', count: 1 }, 'perfil de imagem leva o site para Imagem');
  confere('e a fileira troca junto', await ate(async () => (await naPagina('Padrão')) && !(await naPagina('Filme')), 'fileira de imagem', 5000).catch(() => false));
  await clicarTexto('.uso', 'Veo');
  await espera({ modo: 'video', modelo: 'veo-3.1', duration: 6, resolution: '1080p', generateAudio: true }, 'perfil de vídeo leva o site para Vídeo');
  await dormir(500);
  await t.tecla('1', 'Digit1', 49, 1);
  await espera({ modelo: 'seedance-2.5', duration: 8 }, 'Alt+1 é o primeiro perfil de vídeo');

  // ---------- Blocos: juntar, contar, avisar e tirar ----------
  await t.js("document.querySelector('#editor').textContent='um gato na janela';leu()");
  await clicarTexto('#abas button', 'Blocos');
  confere('no vídeo, o movimento vem primeiro', await ate(() => painel.js('document.querySelector(".grupo h2").textContent.startsWith("Movimento")'), 'grupos', 4000).catch(() => false));
  confere('sem bloco escolhido não há contador', (await barraDeBaixo()) === '');
  confere('os exemplos de movimento são minivídeos', await ate(() => painel.js("[...document.querySelectorAll('.grupo img')].slice(0,3).every(i=>i.currentSrc.endsWith('-anim.webp')&&i.complete&&i.naturalWidth>0)"), 'minivídeos', 5000).catch(() => false));
  await salvar(painel, 'v-movimento');
  const [orbita, foto, retrato, manha, tarde] = ['mov-orbita', 'fotorrealista', 'canon-retrato', 'manha', 'fim-de-tarde'].map(bloco);
  await clicarTexto('.ficha', orbita.nome);
  await igual(`um gato na janela, ${orbita.texto}`, 'bloco de movimento entra');
  confere('contador no singular', await ate(async () => (await barraDeBaixo()) === '1 bloco escolhido', 'contador', 5000).catch(() => false), await barraDeBaixo());
  await clicarTexto('.ficha', foto.nome);
  await clicarTexto('.ficha', retrato.nome);
  const juntos = [...new Set([...orbita.texto.split(', '), ...foto.video.split(', '), ...retrato.video.split(', ')])].join(', ');
  await igual(`um gato na janela, ${juntos}`, 'no vídeo entra o texto de vídeo, sem repetir frase');
  confere('nada de foto no texto', !/photograph|1\/1000s/.test(await prompt()));
  confere('contador acompanha', await ate(async () => (await barraDeBaixo()) === '3 blocos escolhidos', 'contador', 5000).catch(() => false), await barraDeBaixo());
  confere('tipos diferentes não dão alerta', (await alertas()).length === 0);
  await clicarTexto('.ficha', manha.nome);
  await dormir(200);
  await clicarTexto('.ficha', tarde.nome);
  confere('dois do mesmo tipo dão alerta', await ate(async () => (await alertas())[0]?.startsWith(`${manha.nome} e ${tarde.nome} são do mesmo tipo: Luz.`), 'alerta', 6000).catch(() => false), JSON.stringify(await alertas()));
  await painel.clicar('#escolhidos');
  confere('a lista mostra todos', await ate(() => painel.js('document.querySelectorAll(".escolhidos li").length===5'), 'lista', 3000).catch(() => false));
  confere('e marca os que não combinam', (await painel.js('document.querySelectorAll(".escolhidos li > i").length')) === 2);
  await dormir(300);
  await salvar(painel, 'v-alerta');
  await clicarTexto('.alerta .pilula', 'Ficar só com ' + tarde.nome);
  confere('um clique resolve', await ate(async () => !(await alertas()).length && (await barraDeBaixo()) === '4 blocos escolhidos', 'resolvido', 6000).catch(() => false), await barraDeBaixo());
  confere('tira só o outro', !(await prompt()).includes('early morning') && (await prompt()).includes(tarde.texto.split(', ')[0]));
  await painel.clicar(`.escolhidos li button[aria-label^="Tirar ${foto.nome}"]`);
  confere('o X tira um bloco', await ate(async () => (await barraDeBaixo()) === '3 blocos escolhidos', 'tirou', 6000).catch(() => false), await barraDeBaixo());
  confere('e a frase que é de outro fica', (await painel.js(`[...document.querySelectorAll('.ficha[aria-pressed=true]')].map(b=>b.innerText.trim())`)).includes(retrato.nome));
  confere('a lista continua aberta', await painel.js('document.querySelector("#escolhidos").ariaExpanded==="true"'));
  await salvar(painel, 'v-escolhidos');
  await clicarTexto('.escolhidos .pilula', 'Tirar todos');
  await igual('um gato na janela', 'Tirar todos devolve o texto da pessoa');
  confere('contador some', await ate(async () => (await barraDeBaixo()) === '', 'sem contador', 5000).catch(() => false));
  // Posto no vídeo, tirado na imagem.
  await clicarTexto('.ficha', foto.nome);
  await igual(`um gato na janela, ${foto.video}`, 'bloco com o texto de vídeo');
  await t.clicar(T('mode-tab-image'));
  await dormir(900);
  confere('continua marcado no modo Imagem', await ate(async () => (await barraDeBaixo()) === '1 bloco escolhido', 'contador', 5000).catch(() => false));
  await clicarTexto('.ficha', foto.nome);
  await igual('um gato na janela', 'e sai no modo Imagem');
  await clicarTexto('.ficha', foto.nome);
  await igual(`um gato na janela, ${foto.texto}`, 'na imagem entra o texto de imagem');
  await clicarTexto('.ficha', foto.nome);
  await igual('um gato na janela', 'e sai de novo');
  await t.clicar(T('mode-tab-video'));

  // ---------- Histórico e última configuração ----------
  await dormir(700);
  await t.clicarSombra('Filme');
  await espera({ duration: 8, resolution: '1080p' }, 'de volta ao vídeo');
  await dormir(700);
  await t.clicar(T('generate-button'));
  await clicarTexto('#abas button', 'Histórico');
  confere('histórico guarda o vídeo', await ate(() => painel.js('document.querySelector(".uso")?.innerText.includes("Seedance 2.5")'), 'histórico', 5000).catch(() => false), await painel.js('document.querySelector("#itens").innerText'));
  await t.js("ctx={...ctx,duration:12};desenha()");
  await dormir(600);
  await clicarTexto('.uso', 'um gato');
  await espera({ duration: 8, prompt: 'um gato na janela' }, 'usar do histórico repõe o vídeo');
  await dormir(600);
  await barra.clicar('[data-navegar=recarregar]');
  await dormir(1200);
  await espera({ modo: 'video', modelo: 'seedance-2.5', resolution: '1080p', aspectRatio: '9:16', duration: 8, generateAudio: false, prompt: 'um gato na janela' }, 'recarregar repõe o vídeo como estava', 14000);
  await dormir(500);

  // ---------- Painel de um vídeo ----------
  await ate(() => t.js("!!document.querySelector('#g-filme')"), 'grade');
  await t.js("abrirFoto(document.querySelector('#g-grande').src.replace('r=480','r=1440'))");
  await ate(() => naPagina('Copiar original'), 'foto aberta');
  await t.js('abrirVideo()');
  confere('vídeo não tem Copiar', await ate(async () => !(await naPagina('Copiar original')), 'sem copiar', 4000).catch(() => false));
  await dormir(500);
  await t.js("scrollTo(0,0)");
  const cor = (id) => t.js(`getComputedStyle(document.querySelector('${T(id)}')).backgroundColor`);
  confere('o destaque é do Download', (await cor('generation-download')) === 'rgb(255, 71, 255)' && (await cor('generation-action-extend')) === 'rgb(47, 47, 47)', await cor('generation-download'));
  await salvar(t, 'v-video');
  await t.tecla('C', 'KeyC', 67, 10);
  await aviso(t, 'Abra uma imagem primeiro');
  confere('Ctrl+Shift+C não copia outra imagem', true);
  await t.manda('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: saida });
  await t.clicar(T('generation-download'));
  await aviso(t, 'Vídeo original baixado', 15000);
  const arquivo = path.join(saida, 'ondas.mp4');
  confere('Download traz o arquivo original', await ate(() => fs.existsSync(arquivo) && fs.statSync(arquivo).size === 300012, 'arquivo', 5000).catch(() => false) && doServidor().includes('orig filme') && (await t.js('baixouSite')) === 0);
  await dormir(300);
  confere('dá para salvar o prompt do vídeo', !!(await porDica(t, 'Salvar prompt e modelo').catch(() => null)));
  await t.js("document.querySelector('#fundo').remove()");
  await dormir(300);
  await t.clicar('#g-filme', 'right');
  await ate(() => naPagina('Aprovada'), 'menu do vídeo');
  const itens = (await t.sombra()).filter((x) => x.tag === 'BUTTON').map((x) => x.texto);
  confere('botão direito no vídeo: baixar e etiquetas', itens.includes('Baixar original') && !itens.some((x) => /Copiar|Comparar|Ver em/.test(x)), itens.join());
  await salvar(t, 'v-menu');
  await t.clicarSombra('Aprovada');
  await t.tecla('Escape', 'Escape', 27);
  await clicarTexto('#abas button', 'Fotos');
  await ate(() => painel.js("document.querySelectorAll('.grade .miniatura').length===1"), 'vídeo com etiqueta');
  confere('com a marca de vídeo', await painel.js("!!document.querySelector('.grade .miniatura .e-video')"));
  await painel.clicar('.grade .miniatura');
  await ate(() => painel.js("!!document.querySelector('.miniatura.grande')"), 'detalhe');
  confere('na lista, vídeo só se baixa', JSON.stringify(await painel.js("[...document.querySelectorAll('.acoes .pilula')].map(x=>x.innerText)")) === '["Baixar original"]', JSON.stringify(await painel.js("[...document.querySelectorAll('.acoes .pilula')].map(x=>x.innerText)")));
  confere('o app nunca apertou Generate', JSON.stringify(await t.js('gerados')) === '[]');
  confere('sem erros de script', ![barra, painel, t].some((x) => x.erros.length), [barra, painel, t].flatMap((x) => x.erros).join(' | '));
  await fechar();
} catch (e) { falhou(e.stack); if (t) await salvar(t, 'falha').catch(() => {}); if (painel) await salvar(painel, 'falha-painel').catch(() => {}); } finally { terminar(); }
