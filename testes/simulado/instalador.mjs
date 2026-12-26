// Instalar, atualizar e desinstalar de verdade, com a build de teste (MP_TESTE): outro nome no Windows e outra pasta de dados.
// uso: node testes/simulado/instalador.mjs <Setup de teste> <pasta de trabalho> <pasta das fotos>
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { assinar, novaChave, textoDaPublica } from '../../ferramentas/assinatura.mjs';
import { ate, dormir, ligar, telas } from './cdp.mjs';

const [setup, base, saida] = process.argv.slice(2).map((p) => path.resolve(p));
const PORTA = Number(process.env.MP_PORTA || 9333), LOJA = PORTA - 700, NOME = 'Multi PicsArt Teste';
const pasta = path.join(base, 'Pasta com acentuação', NOME), exe = path.join(pasta, 'Multi PicsArt.exe');
const dados = path.join(process.env.LOCALAPPDATA, 'MultiPicsArtTeste');
const chave = novaChave();
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORTA} --remote-allow-origins=*`, MP_ATUALIZAR_DE: `http://127.0.0.1:${LOJA}`, MP_ATUALIZAR_CHAVE: textoDaPublica(chave) };
let falhas = 0;
const confere = (nome, ok, extra = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', nome, ok ? '' : extra); };
const espera = (f, nome, ms) => ate(f, nome, ms).then(() => true, () => false);
const ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${c}`], { encoding: 'utf8' }).trim();
const registro = (campo) => ps(`(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${NOME}' -ErrorAction SilentlyContinue).${campo}`);
const [menu, mesa] = ps("[Environment]::GetFolderPath('Programs'); [Environment]::GetFolderPath('Desktop')").split(/\r?\n/).map((p) => path.join(p, NOME + '.lnk'));
const silencioso = (...a) => spawnSync(setup, ['/S', ...a], { env, timeout: 60000 }).status;
const janela = async () => { const t = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('tauri.localhost')), 'janela', 30000)); await ate(() => t.js('document.readyState==="complete"'), 'tela'); return t; };
const fechada = () => espera(async () => (await telas(PORTA).catch(() => null)) === null, 'fechada', 20000);
const abrirApp = async () => { spawn(exe, [], { env, detached: true, stdio: 'ignore' }).unref(); const t = await janela(); await ate(() => t.js('!!document.querySelector(".conta")'), 'contas', 20000); return t; };

const janelas = [];
let lista = null;
const loja = http.createServer((q, r) => {
  if (q.url === '/latest.json' && lista) r.end(JSON.stringify(lista));
  else if (q.url === '/Setup.exe') r.end(fs.readFileSync(setup));
  else r.writeHead(404).end();
}).listen(LOJA, '127.0.0.1');

try {
  confere('começa sem nada instalado', !registro('DisplayVersion') && !fs.existsSync(dados));

  // ---------- Silencioso ----------
  confere('pasta sincronizada é recusada', silencioso('/D=G:\\My Drive\\Teste') === 1 && !fs.existsSync('G:\\My Drive\\Teste'));
  confere('instala em silêncio', silencioso('/D=' + pasta) === 0);
  confere('só os quatro arquivos', fs.readdirSync(pasta).sort().join() === 'Desinstalar.exe,LICENSE.txt,Multi PicsArt.exe,THIRD-PARTY-LICENSES.md', fs.readdirSync(pasta).join());
  confere('aparece nos aplicativos instalados', registro('InstallLocation') === pasta && /^\d+\.\d+\.\d+$/.test(registro('DisplayVersion')), registro('InstallLocation'));
  confere('atalho no menu, e não na área de trabalho', fs.existsSync(menu) && !fs.existsSync(mesa));

  const juntas = await Promise.all([0, 1].map(() => new Promise((r) => spawn(setup, ['/S', '/D=' + pasta], { env }).on('exit', r))));
  confere('duas instalações juntas esperam a vez', juntas.join() === '0,0' && fs.readdirSync(pasta).length === 4 && fs.statSync(exe).size > 1e7, juntas.join());

  let app = await abrirApp();
  const inv = (c) => app.js(`__TAURI_INTERNALS__.invoke(${JSON.stringify(c)})`);
  const tec = await inv('tecnicas');
  confere('o app sabe que é a versão instalada', tec.tipo === 'instalado' && fs.existsSync(path.join(dados, 'multi-picsart.db')), JSON.stringify(tec));
  confere('com o app aberto, recusa e não estraga nada', silencioso('/D=' + pasta) === 2 && fs.readdirSync(pasta).length === 4);

  // ---------- Atualização pedida pelo app ----------
  fs.rmSync(menu); // a pessoa apagou o atalho: atualizar não traz de volta
  fs.writeFileSync(path.join(pasta, 'LICENSE.txt'), 'antiga');
  fs.writeFileSync(path.join(pasta, 'meu arquivo.txt'), 'meu');
  lista = { version: '9.9.9', notes: '• Teste', platforms: { 'windows-x86_64': { url: `http://127.0.0.1:${LOJA}/Setup.exe`, signature: assinar(chave, fs.readFileSync(setup), 'Setup.exe', '9.9.9') } } };
  await inv('atualizacao_procurar');
  confere('baixa a versão nova sozinho', await espera(async () => (await inv('estado')).atualizacao.fase === 'pronta', 'pronta', 40000), JSON.stringify((await inv('estado')).atualizacao));
  await Promise.race([inv('atualizacao_aplicar').catch(() => {}), dormir(1500)]); // a tela some no meio da resposta
  confere('fecha para atualizar', await fechada());
  app = await janela(); await ate(() => app.js('!!document.querySelector(".conta")'), 'de volta', 20000);
  confere('atualizou e abriu de novo', fs.readFileSync(path.join(pasta, 'LICENSE.txt'), 'utf8').startsWith('MIT') && registro('InstallLocation') === pasta);
  confere('não recria atalho apagado nem mexe no arquivo da pessoa', !fs.existsSync(menu) && fs.readFileSync(path.join(pasta, 'meu arquivo.txt'), 'utf8') === 'meu');
  confere('o instalador baixado é apagado', await espera(() => !fs.existsSync(path.join(dados, 'atualizacao', 'Setup.exe')), 'limpo', 15000));

  // ---------- Janela, só com o teclado, com o app aberto ----------
  const outra = PORTA + 1;
  const abrirSetup = async (arquivo, ...args) => {
    janelas.push(spawn(arquivo, args, { env: { ...env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${outra} --remote-allow-origins=*` }, stdio: 'ignore' }));
    const t = await ligar(await ate(async () => (await telas(outra)).find((x) => x.url.includes('tauri.localhost')), 'instalador', 30000));
    await ate(() => t.js('!!document.querySelector("#botoes .p")'), 'botões');
    return t;
  };
  let t = await abrirSetup(setup);
  const foto = async (n) => { for (const c of ['dark', 'light']) { await t.manda('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: c }] }); await dormir(450); fs.writeFileSync(path.join(saida, `in-${n}-${c}.png`), await t.foto()); } };
  const titulo = () => t.js('document.querySelector("h1")?.textContent||""');
  const enter = () => t.tecla('Enter', 'Enter', 13).then(() => t.js('document.activeElement.click()'));
  const idioma = async (n) => { await t.js(`(()=>{const s=document.querySelector('select');s.value=${n};s.dispatchEvent(new Event('change'))})()`); };
  for (const [n, inicio] of [[2, 'Update'], [3, 'Actualizar'], [0, 'Atualizar'], [1, 'Atualizar']]) { await idioma(n); confere('idioma ' + n, (await titulo()).startsWith(inicio), await titulo()); }
  await foto('boas'); await enter();
  confere('licença: só avança depois de aceitar', await t.js('document.querySelector("#botoes .p").disabled'));
  await t.js('document.querySelector("input[type=checkbox]").click()'); await foto('licenca'); await t.js('document.querySelector("#botoes .p").focus()'); await enter();
  confere('traz a pasta da instalação atual', (await t.js('document.querySelector("#pasta").value')) === pasta);
  confere('apagar os dados vem à vista e desmarcado', await t.js(`(()=>{const l=[...document.querySelectorAll('label')].find(x=>/dados|contas/i.test(x.textContent)&&x.querySelector('input'));return !!l&&!l.querySelector('input').checked})()`));
  confere('com o app aberto, oferece fechar', await espera(() => t.js('!document.querySelector("#aberta").hidden&&document.querySelector("#aberta input").checked'), 'aberta', 5000));
  await foto('destino'); await t.js('document.querySelector("#botoes .p").focus()'); await enter();
  await dormir(500); fs.writeFileSync(path.join(saida, 'in-fazer.png'), await t.foto());
  confere('fecha o app e instala', await espera(() => t.js('document.querySelector("h1")?.textContent.length>3&&document.querySelectorAll("#botoes button").length===2&&!document.querySelector("progress")'), 'fim', 40000), await titulo());
  confere('terminou certo', !(await t.js('!!document.querySelector("p.erro")')) && await espera(() => fs.readdirSync(pasta).length === 5, 'arquivos', 10000), await t.js('document.body.innerText'));
  await foto('fim');
  confere('nenhum erro de script no instalador', t.erros.length === 0, t.erros.join());
  await Promise.race([t.js('document.querySelector("#botoes button").click()').catch(() => {}), dormir(1500)]);
  await dormir(1000);

  // ---------- Desinstalar ----------
  t = await abrirSetup(path.join(pasta, 'Desinstalar.exe'), '--desinstalar');
  await foto('desinstalar');
  confere('caminho comprido cabe no cartão', await t.js('document.querySelector("#cartao").scrollWidth<=document.querySelector("#cartao").clientWidth'));
  confere('desinstalar: manter os dados é o padrão', await t.js('!document.querySelector("input[type=checkbox]").checked'));
  await t.js('document.querySelector("input[type=checkbox]").click()');
  confere('avisa o que se perde', await t.js('!document.querySelector("#perda").hidden')); await foto('perda');
  await t.js('document.querySelector("#botoes .p").click()');
  confere('desinstala', await espera(() => t.js('document.querySelectorAll("#botoes button").length===1'), 'removido', 30000), await t.js('document.body.innerText'));
  confere('some da lista, dos atalhos e apaga os dados pedidos', !registro('DisplayVersion') && !fs.existsSync(menu) && !fs.existsSync(mesa) && !fs.existsSync(dados));
  confere('o arquivo da pessoa fica', fs.readdirSync(pasta).join() === 'meu arquivo.txt', fs.readdirSync(pasta).join());
  await Promise.race([t.js('document.querySelector("#botoes button").click()').catch(() => {}), dormir(1500)]);

  // ---------- Desinstalar em silêncio mantém os dados ----------
  fs.mkdirSync(dados); fs.writeFileSync(path.join(dados, 'x'), 'x');
  // A pasta ficou com o arquivo da pessoa: o programa vai para uma subpasta, sem se misturar.
  const sub = path.join(pasta, NOME);
  confere('instala de novo, sem se misturar', silencioso('/D=' + pasta) === 0 && registro('InstallLocation') === sub && fs.existsSync(menu) && fs.readdirSync(pasta).length === 2);
  const silenciosa = registro('QuietUninstallString');
  confere('comando silencioso registrado', /--desinstalar \/S$/.test(silenciosa), silenciosa);
  spawnSync(path.join(sub, 'Desinstalar.exe'), ['--desinstalar', '/S'], { timeout: 20000 });
  confere('desinstala em silêncio', await espera(() => !registro('DisplayVersion') && !fs.existsSync(sub), 'saiu', 20000));
  confere('e mantém os dados', fs.existsSync(path.join(dados, 'x')));
} catch (e) { falhas++; console.log('FALHA', e.stack); } finally {
  loja.close();
  for (const j of janelas) j.kill(); // só as que este teste abriu
  // Só o que este teste criou, todo com nome de teste.
  const sobrou = registro('InstallLocation');
  if (sobrou.startsWith(base)) spawnSync(path.join(sobrou, 'Desinstalar.exe'), ['--desinstalar', '/S'], { timeout: 20000 });
  for (const f of [menu, mesa]) fs.rmSync(f, { force: true });
  await dormir(1500);
  fs.rmSync(dados, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
process.exit(falhas ? 1 : 0);
