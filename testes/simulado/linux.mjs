// O app no Linux contra o site simulado. Roda dentro do Linux, com picsart.com apontando para 127.0.0.1:443 e o
// certificado do simulador aceito só para estes programas (`unshare -m` com cópias de /etc/hosts e da lista de certificados).
// Uso: node linux.mjs <app> <pasta-com-cert-e-imagens> <pasta-de-trabalho>
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir } from './cdp.mjs';
import { ligar, telas } from './webkit.mjs';

const [exe, sim, saida] = process.argv.slice(2).map((p) => path.resolve(p)), PORTA = 9777, FOTOS = path.join(saida, 'fotos');
const pasta = path.join(saida, 'Pasta com acentuação'), dados = path.join(pasta, 'dados'), programa = path.join(pasta, 'app');
fs.mkdirSync(dados, { recursive: true }); fs.mkdirSync(FOTOS, { recursive: true }); fs.copyFileSync(exe, programa); fs.chmodSync(programa, 0o755);
let falhas = 0, app, barra, registro = '';
const confere = (nome, ok, extra = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', nome, ok ? '' : extra); };
const servidor = spawn(process.execPath, [path.join(import.meta.dirname, 'servidor.mjs'), sim, '443']);
servidor.stdout.on('data', (d) => { registro += d; });
const inv = (c, a = {}) => barra.js(`__TAURI_INTERNALS__.invoke(${JSON.stringify(c)},${JSON.stringify(a)})`);
const salvar = async (t, n) => fs.writeFileSync(path.join(FOTOS, n + '.png'), await t.foto());
/** A janela inteira, como a pessoa vê, com todas as telas dentro. */
const janela = (n) => execFileSync('python3', [path.join(import.meta.dirname, 'janela.py'), 'foto', path.join(FOTOS, n + '.png')], { encoding: 'utf8' }).trim();
const clicarNaSombra = async (t, inicio) => { const [x, y] = await t.ondeSombra(inicio); execFileSync('python3', [path.join(import.meta.dirname, 'janela.py'), 'clique', Math.round(x), Math.round(y) + 60]); };
const area = () => execFileSync('python3', [path.join(import.meta.dirname, 'janela.py'), 'area'], { encoding: 'utf8', timeout: 15000 }).trim();
const abrir = async () => {
  app = spawn(programa, [], { env: { ...process.env, WEBKIT_INSPECTOR_HTTP_SERVER: `127.0.0.1:${PORTA}`, GDK_CORE_DEVICE_EVENTS: '1' } });
  app.stderr.on('data', (d) => { if (!/libEGL|dri|EGL/i.test(d)) process.stdout.write('app: ' + d); });
  barra = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.startsWith('tauri:')), 'barra', 30000));
  await ate(() => barra.js('!!document.querySelector(".conta")'), 'contas');
};
const vistas = new Set();
const telaNova = async () => { const a = await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('picsart.com') && !vistas.has(t.ws)), 'tela da conta'); vistas.add(a.ws); const t = await ligar(a); await ate(() => t.js('!!document.querySelector("#u,#g-grande")&&!!window.__multiPicsart'), 'site', 20000); return t; };
const entrar = async (t, nome) => { await t.js(`document.querySelector('#u').value=${JSON.stringify(nome)}`); await t.clicar('#entrar'); };
const aviso = (t, inicio, ms) => ate(async () => (await t.sombra()).find((x) => x.tag === 'DIV' && x.texto.startsWith(inicio)), 'aviso ' + inicio, ms);

try {
  await ate(() => registro.includes('pronto'), 'servidor');
  await abrir();
  const t1 = await telaNova();
  confere('abre com uma conta', (await barra.js('document.querySelectorAll(".conta").length')) === 1);
  await inv('definir', { chave: 'idioma', valor: 'pt-BR' });
  await ate(() => t1.js("window.primeiraLingua?.startsWith('pt')&&document.readyState==='complete'"), 'site em português', 20000);
  confere('o site abre no idioma do app', true);
  t1.erros.length = 0; // a recarga corta um pedido do próprio site simulado, e o WebKit anota isso
  await entrar(t1, 'conta_um');
  await ate(() => barra.js('document.querySelector("#contas").innerText.includes("@conta_um")'), 'nome na barra');
  await barra.clicar('#adicionar');
  const t2 = await telaNova();
  confere('conta 2 nasce sem a sessão da outra', (await t2.js('document.cookie')) === '' && !(await t2.js('localStorage.getItem("nome")')));
  await entrar(t2, 'conta_dois');
  await ate(() => barra.js('document.querySelector("#contas").innerText.includes("@conta_dois")'), 'nome 2');
  confere('o site não chama os comandos da barra', (await t1.js('__TAURI_INTERNALS__.invoke("remover",{id:1}).then(()=>"CHAMOU",()=>"não")')) === 'não');
  await barra.clicar('.conta:nth-child(1)');
  await ate(() => barra.js('document.querySelector("[aria-selected=true]").innerText.includes("@conta_um")'), 'troca');
  confere('troca com um clique', true);
  console.log('      ', janela('janela'));

  await t1.clicar('#g-grande');
  await ate(() => t1.js('document.querySelector("#aberta").title === "Arraste a imagem para outro app"'), 'original pronto', 60000);
  await salvar(t1, 'painel');
  // O evento mandado à janela às vezes se perde no WSL, antes de chegar ao app: vale a primeira vez que o aviso aparece.
  let vez = 0;
  do { await clicarNaSombra(t1, 'Copiar original'); vez++; } while (vez < 4 && !(await ate(async () => (await t1.sombra()).find((x) => /^(Copiando|Original copiado)/.test(x.texto)), 'copiando', 2500).catch(() => null)));
  console.log('       cliques até copiar:', vez);
  await aviso(t1, 'Original copiado 9984 × 6656', 30000);
  confere('original na área de transferência', area() === 'image/png 9984x6656', area());
  await barra.clicar('.conta:nth-child(1)');

  // Painel e configurações.
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('!document.querySelector("#painel").hidden&&!document.querySelector("#fundo").hidden'), 'configurações');
  await salvar(barra, 'config'); console.log('      ', janela('config-janela'));
  confere('técnicas dizem Linux', /linux/i.test(JSON.stringify(await inv('tecnicas'))), JSON.stringify(await inv('tecnicas')));
  await barra.clicar('#fechar-config');
  await t1.js(`__TAURI_INTERNALS__.invoke('lateral',{aba:'prompts'})`);
  const p = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('painel.html')), 'painel lateral'));
  await ate(() => p.js('document.body.innerText.length>40'), 'conteúdo do painel');
  await dormir(500); console.log('      ', janela('lateral')); await salvar(p, 'lateral-so');
  confere('painel lateral abre', true);
  await t1.js(`__TAURI_INTERNALS__.invoke('lateral',{aba:null})`);

  // Fechar e abrir: login e dados continuam.
  await Promise.race([barra.clicar('[data-janela=fechar]').catch(() => {}), dormir(1500)]); // a tela some antes de responder
  confere('fecha pela barra', await ate(() => app.exitCode !== null || app.signalCode, 'fechou', 10000).then(() => true, () => false));
  vistas.clear();
  await abrir();
  const de = await telaNova();
  confere('a sessão continua depois de fechar', (await de.js('document.cookie')).includes('conta_um') || !(await de.js('!!document.querySelector("#u")')), await de.js('document.cookie'));
  confere('as duas contas continuam', (await inv('estado')).contas.map((c) => c.nome).join() === '@conta_um,@conta_dois', JSON.stringify((await inv('estado')).contas.map((c) => c.nome)));
  const pastas = () => fs.readdirSync(path.join(dados, 'navegador')).filter((n) => /^[0-9a-f]{32}$/.test(n)).length;
  const antes = pastas(), contas = (await inv('estado')).contas;
  const r = await barra.js(`__TAURI_INTERNALS__.invoke('remover',{id:${contas[1].id}}).then(()=>'ok',e=>e)`);
  confere('remover apaga a sessão da conta', r === 'ok' && antes === 2 && pastas() === 1, `${r} ${antes} ${pastas()}`);
  confere('nenhum erro de script', !barra.erros.length && !de.erros.length && !t1.erros.length, JSON.stringify({ barra: barra.erros, de: de.erros, t1: t1.erros }));
} catch (e) { falhas++; console.log('FALHA', e.stack); try { console.log(janela('falha')); } catch { /* sem janela */ } }
app?.kill(); servidor.kill();
console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
process.exit(falhas ? 1 : 0);
