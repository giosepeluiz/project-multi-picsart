// Usa o app de ponta a ponta contra o site simulado.
// Uso: node fluxo.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, app, aqui, aviso, barra, confere, doServidor, entrar, exe, falhou, fechar, PORTA, saida, salvar, sim, telaNova, terminar } from './preparar.mjs';

// A versão vem de um lugar só.
const VERSAO = fs.readFileSync(path.join(import.meta.dirname, '../../src-tauri/Cargo.toml'), 'utf8').match(/^version = "(.+)"/m)[1];

try {
  await abrir();
  confere('abre com uma conta só', (await barra.js('document.querySelectorAll(".conta").length')) === 1);
  const t1 = await telaNova();
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  await entrar(t1, 'conta_um');
  await ate(() => barra.js('document.querySelector("#contas").innerText.includes("@conta_um")'), 'nome na barra');
  confere('nome da conta aparece na barra', true);

  // Uma a uma, até cinco.
  const t = { 1: t1 };
  for (let i = 2; i <= 5; i++) {
    await barra.clicar('#adicionar');
    t[i] = await telaNova();
    confere(`conta ${i} nasce sem a sessão das outras`, (await t[i].js('document.cookie')) === '');
    await entrar(t[i], 'conta_' + i);
    await ate(() => barra.js(`document.querySelectorAll(".conta").length===${i} && document.querySelector("[aria-selected=true]").innerText.includes("@conta_${i}")`), 'conta ' + i);
    if (i === 3) await salvar(barra, 'barra-3-contas');
  }
  confere('copiar não fica na barra', !(await barra.js('document.querySelector("header").innerText.includes("Copiar")')));
  confere('o + some com cinco contas', await barra.js('document.querySelector("#adicionar").hidden'));
  confere('sexta conta é recusada pelo app', (await barra.js('__TAURI_INTERNALS__.invoke("adicionar").then(()=>"criou",e=>e)')) === 'limite');

  // Permissões: o site não alcança comandos da barra nem o contrário.
  for (const c of ['remover', 'adicionar', 'definir', 'janela', 'plugin:window|close']) confere(`site não pode chamar ${c}`, (await t1.js(`__TAURI_INTERNALS__.invoke("${c}",{id:1,acao:"fechar",chave:"tema",valor:"claro",label:"principal"}).then(()=>"CHAMOU",()=>"negado")`)) === 'negado');
  for (const u of ['https://evil.example/a', 'file:///C:/Windows/win.ini', 'http://127.0.0.1/']) confere('endereço recusado ' + u, (await t1.js(`__TAURI_INTERNALS__.invoke("entrega_inicio",{url:"${u}",nome:"x",bytes:null}).then(()=>"ACEITOU",e=>e)`)) === 'endereco');
  confere('nome falso recusado', (await t1.js('__TAURI_INTERNALS__.invoke("identidade",{nome:"@<img src=x onerror=alert(1)>",foto:null}).then(()=>"ACEITOU",e=>e)')) === 'nome');

  // Trocar com um clique e com atalho.
  await barra.clicar('.conta:nth-child(1)');
  await ate(() => barra.js('document.querySelector("[aria-selected=true]").innerText.includes("@conta_um")'), 'troca por clique');
  const { id: troca } = await aviso(t1, 'Você está em @conta_um');
  await dormir(400);
  await salvar(t1, 'troca');
  // O nome já herdou a animação das estrelas do carregamento: aqui ele precisa ficar reto e parado.
  const { model: { content: c } } = await t1.manda('DOM.getBoxModel', { nodeId: await t1.negrito(troca) });
  confere('aviso de troca: nome reto e sem foto', c[1] === c[3] && c[0] === c[6]);
  await t1.tecla('2', 'Digit2', 50, 2);
  await ate(() => barra.js('document.querySelector("[aria-selected=true]").innerText.includes("@conta_2")'), 'Ctrl+2');
  await barra.tecla('1', 'Digit1', 49, 2);
  await ate(() => barra.js('document.querySelector("[aria-selected=true]").innerText.includes("@conta_um")'), 'Ctrl+1');
  confere('troca por clique e por atalho', true);

  // Copiar sem imagem aberta, depois 8K.
  await t1.tecla('C', 'KeyC', 67, 10);
  await aviso(t1, 'Abra uma imagem');
  confere('copiar sem imagem avisa', true);
  await t1.clicar('#g-grande');
  await ate(() => t1.js('document.querySelector("#aberta").title === "Arraste a imagem para outro app"'), 'original pronto', 60000);
  confere('botões e preparo do original', (await t1.sombra()).filter((x) => x.tag === 'BUTTON' && x.texto === 'Copiar original').length === 1);
  confere('banner de publicidade escondido', await t1.js('document.querySelector("#anuncio").offsetHeight === 0'));
  await salvar(t1, 'painel');
  const conferirArea = (arq) => execFileSync('powershell', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(aqui, 'area.ps1'), path.join(sim, arq)], { encoding: 'utf8' }).trim();
  let ini = Date.now();
  await t1.clicarSombra('Copiar original');
  await aviso(t1, 'Original copiado 9984 × 6656', 60000);
  console.log('      copiar 8K:', Date.now() - ini, 'ms');
  await salvar(t1, 'copiado');
  let r = conferirArea('grande.jpg');
  confere('8K na área de transferência', r.includes('png=igual') && r.includes('dib=igual') && r.includes('historico=0'), r);
  // Baixar: a tela do Windows sugere o nome e o arquivo sai com os mesmos bytes.
  const alvo = path.join(saida, 'baixado ção.jpg');
  await t1.clicar('[data-testid=generation-download]');
  const s1 = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(aqui, 'salvar.ps1'), String(app.pid), alvo], { encoding: 'latin1' });
  await aviso(t1, 'Imagem salva', 20000);
  confere('baixar grava os mesmos bytes', fs.readFileSync(alvo).equals(fs.readFileSync(path.join(sim, 'grande.jpg'))) && /sugerido=bancada/.test(s1));
  // PNG com transparência, pelo botão direito e pelo teclado.
  confere('o Download do site não rodou junto', (await t1.js('baixouSite')) === 0);
  await t1.clicar('[data-testid=panel-close]');
  await t1.clicar('#g-alfa', 'right');
  await ate(async () => (await t1.sombra()).filter((x) => x.tag === 'BUTTON' && x.texto === 'Copiar original').length === 1, 'menu');
  await salvar(t1, 'menu');
  await t1.clicarSombra('Copiar original');
  await aviso(t1, 'Original copiado 4096 × 2731', 60000);
  r = conferirArea('alfa.png');
  confere('4K com transparência na área', r.includes('png=igual') && r.includes('dib=igual'), r);
  await t1.clicar('#g-grande');
  await dormir(300);
  await t1.tecla('C', 'KeyC', 67, 10);
  await aviso(t1, 'Original copiado 9984', 60000);
  confere('Ctrl+Shift+C', true);

  // Últimas cópias: copiar de novo pelo painel, sem o site e sem baixar outra vez.
  const buscas = doServidor().length;
  await t1.js('__TAURI_INTERNALS__.invoke("lateral",{aba:"fotos"})');
  const lateral = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel'));
  const copias = () => lateral.js('[...document.querySelectorAll(".tira .miniatura")].map(b=>b.title)');
  await ate(async () => (await copias()).length === 2, 'duas cópias na lista');
  const antes = await copias();
  confere('últimas cópias, a mais nova na frente e sem repetir', antes[0].includes('9984 × 6656') && antes[1].includes('4096 × 2731'), antes.join(' | '));
  await dormir(600);
  await salvar(lateral, 'copias');
  await lateral.clicar('.tira .miniatura:nth-child(2)');
  await ate(() => lateral.js('document.querySelector("#recado").innerText.includes("4096 × 2731")'), 'copiada de novo', 20000);
  confere('copiar de novo põe os mesmos bytes', conferirArea('alfa.png').includes('png=igual'));
  await ate(async () => (await copias())[0].includes('4096'), 'ordem nova');
  await lateral.clicar('.tira .miniatura:nth-child(2)');
  await ate(() => lateral.js('document.querySelector("#recado").innerText.includes("9984 × 6656")'), 'copiada de novo', 20000);
  confere('sem baixar outra vez', doServidor().length === buscas);
  await lateral.js('[...document.querySelectorAll(".pilula")].find(b=>b.innerText==="Esvaziar").click()');
  confere('esvaziar limpa a lista', await ate(async () => (await copias()).length === 0, 'lista vazia', 5000).catch(() => false));
  await lateral.clicar('#fechar');
  await dormir(500);

  // Erros de propósito.
  for (const [id, texto] of [['falso', 'O arquivo recebido não é'], ['cortado', 'O arquivo chegou incompleto'], ['desconhecida', 'Não achei o original']]) {
    await t1.clicar('[data-testid=panel-close]');
    await t1.clicar('#g-' + id);
    await ate(() => t1.js(`document.querySelector("#aberta").src.includes("${id}")`), id);
    await dormir(400);
    await t1.tecla('C', 'KeyC', 67, 10);
    await aviso(t1, texto, 30000);
    confere(`imagem ${id}: avisa e não copia`, conferirArea('grande.jpg').includes('png=igual'));
  }
  confere('clique falso por script é ignorado', await t1.js('(()=>{document.querySelector("#g-alfa").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true}));return true})()') && (await t1.sombra()).filter((x) => x.tag === 'BUTTON' && x.texto === 'Copiar original').length === 1);
  await t1.js('__TAURI_INTERNALS__.invoke("arrastar",{url:"https://gcdn.picsart.com/orig/grande"}).catch(()=>{})');
  const dados = path.join(path.dirname(exe), 'dados');
  const soltos = fs.readdirSync(path.join(dados, 'temp'), { recursive: true }).filter((f) => f.endsWith('.jpg'));
  confere('arquivo de arrastar é o original, com nome limpo', soltos.length === 1 && path.basename(soltos[0]) === 'bancada ação.jpg' && fs.readFileSync(path.join(dados, 'temp', soltos[0])).equals(fs.readFileSync(path.join(sim, 'grande.jpg'))), soltos.join());
  confere('busca do original vai sem cookies', !doServidor().includes('COOKIE'));
  await t1.clicar('[data-testid=panel-close]');
  await t1.clicar('#fora');
  await aviso(t1, 'Use e-mail e senha');
  confere('login externo avisa e a página fica', (await t1.js('location.host')) === 'picsart.com');

  // Configurações.
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('innerHeight > 300'), 'painel aberto');
  const corpo = () => barra.js('document.querySelector("#corpo").innerText');
  for (const [n, nome] of [[1, 'aparencia'], [2, 'downloads'], [3, 'contas'], [4, 'dados'], [5, 'privacidade'], [6, 'sobre']]) { await barra.clicar(`#categorias button:nth-child(${n})`); await dormir(400); await salvar(barra, 'config-' + nome); }
  confere('painel cabe na janela', await barra.js('document.querySelector("#painel").getBoundingClientRect().bottom <= innerHeight'));
  confere('Sobre mostra a versão', (await corpo()).includes(VERSAO + ' (beta)'));
  for (const [chave, valor] of [['tema', 'claro'], ['fonte', 'muito-grande'], ['idioma', 'es']]) await barra.js(`__TAURI_INTERNALS__.invoke("definir",{chave:"${chave}",valor:"${valor}"})`);
  await dormir(400);
  await salvar(barra, 'config-claro-es-grande');
  confere('valor inválido é recusado', (await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"tema",valor:"x"}).then(()=>"ACEITOU",e=>e)')) === 'acao');
  // Remover a conta 2 e criar outra no lugar: não pode voltar logada.
  await barra.clicar('#categorias button:nth-child(3)');
  await barra.clicar('#corpo .linha:nth-of-type(2) > .pilula:last-child');
  await barra.clicar('#corpo .perigo');
  await ate(() => barra.js('document.querySelectorAll(".conta").length===4'), 'remover');
  await dormir(2500);
  confere('remover não deixa erro', (await barra.js('document.querySelector("#recado").textContent')) === '');
  await barra.clicar('#adicionar');
  t[2] = await telaNova();
  confere('conta recriada nasce sem sessão', (await t[2].js('document.cookie')) === '');
  await barra.clicar('.conta:nth-child(3)');
  await dormir(500);

  // Fechar, abrir: sessão, última conta e preferências continuam; temporários somem.
  const erros = [barra, ...Object.values(t)].flatMap((x) => x.erros);
  confere('sem erros de script', erros.length === 0, erros.join(' | '));
  await fechar();
  confere('temporários apagados ao fechar', fs.readdirSync(path.join(dados, 'temp')).length === 0);
  await abrir();
  const de = await telaNova();
  confere('reabre na última conta, ainda logada', (await de.js('document.cookie')) === 'u=conta_3');
  confere('tema, texto e idioma continuam', (await barra.js('document.documentElement.dataset.modo+document.documentElement.dataset.fonte+document.documentElement.lang')) === 'claromuito-grandees');
  confere('só a conta usada é aberta', (await telas(PORTA)).filter((x) => x.url.includes('picsart.com')).length === 1);
  await fechar();
} catch (e) { falhou(e.message); if (barra) await salvar(barra, 'falha').catch(() => {}); } finally { terminar(); }
