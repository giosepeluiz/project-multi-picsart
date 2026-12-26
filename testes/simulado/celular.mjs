// O app Android num aparelho ou emulador de verdade, com o site simulado. Uso: node celular.mjs <app-debug.apk> <pasta-com-cert-e-imagens> <pasta-de-saida>
// Precisa do `adb` ligado a um só aparelho, com Android de testes (os de emulador servem): só ele deixa trocar o endereço do site.
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';

const [apk, sim, saida] = process.argv.slice(2).map((p) => path.resolve(p));
const ADB = process.env.ADB || 'adb', APP = 'com.giosepeluiz.multipicsart.teste', SITE = 8943, PORTA = 9777;
let falhas = 0;
const confere = (nome, ok, extra = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', nome, ok ? '' : extra); };
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sh = (c) => adb('shell', c);
const foto = (n) => fs.writeFileSync(path.join(saida, `cel-${n}.png`), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));

/** O que está na tela, com o texto ou o nome para leitor de tela de cada peça. */
const pecas = () => {
  // Com a tela ainda se mexendo, o Android às vezes se nega a ler.
  for (let i = 0; ; i++) { try { sh('uiautomator dump /sdcard/tela.xml'); break; } catch (e) { if (i === 3) throw e; } }
  return [...adb('exec-out', 'cat', '/sdcard/tela.xml').matchAll(/<node [^>]*>/g)].map(([n]) => {
    const de = (a) => new RegExp(` ${a}="([^"]*)"`).exec(n)?.[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#10;/g, '\n') ?? '';
    const [x, y, x2, y2] = de('bounds').match(/-?\d+/g).map(Number);
    return { texto: de('text') || de('content-desc'), classe: de('class'), x: (x + x2) / 2, y: (y + y2) / 2, l: x2 - x, a: y2 - y };
  });
};
const achar = (re, ms = 15000) => ate(() => pecas().find((p) => re.test(p.texto) && p.l > 0), 'na tela: ' + re, ms);
const tocarEm = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
const tocar = async (re, ms) => { const p = await achar(re, ms); tocarEm(p.x, p.y); await dormir(700); return p; };
const voltar = async () => { sh('input keyevent 4'); await dormir(900); };

const servidor = spawn(process.execPath, [path.join(import.meta.dirname, 'servidor.mjs'), sim, String(SITE)]);
let registro = '';
servidor.stdout.on('data', (d) => { registro += d; });

/** As páginas do site, uma por conta. */
const paginas = async () => {
  adb('forward', `tcp:${PORTA}`, `localabstract:webview_devtools_remote_${sh('pidof ' + APP)}`);
  return (await telas(PORTA)).filter((t) => t.url.includes('picsart.com'));
};
const pagina = async (n = 1) => {
  const t = await ligar(await ate(async () => { const p = await paginas(); return p.length >= n && p[0]; }, `${n} página(s)`, 40000));
  await ate(() => t.js('!!document.querySelector("#g-grande") && !!window.__multiPicsart && !document.querySelector("[data-mp-carregando]")'), 'site pronto', 30000);
  return t;
};
const abrir = () => sh(`am start -W -n ${APP}/com.giosepeluiz.multipicsart.MainActivity`);
/** Toque de verdade num ponto da página, em pixels de CSS. */
const tocarNaPagina = async (t, x, y) => { await t.manda('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await t.manda('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const tocarSel = async (t, sel) => { await t.js(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center',inline:'center'})`); await dormir(200); await tocarNaPagina(t, ...(await t.centro(sel))); };
const tocarSombra = async (t, re, ms = 10000) => {
  const a = await ate(async () => (await t.sombra()).filter((x) => x.tag === 'BUTTON' && re.test(x.texto)).at(-1), 'botão ' + re, ms);
  const { model: { content: c } } = await t.manda('DOM.getBoxModel', { nodeId: a.id });
  await tocarNaPagina(t, (c[0] + c[4]) / 2, (c[1] + c[5]) / 2);
};
/** Enquanto grava, o Android põe `.pending` no nome. */
const guardados = () => sh('find /sdcard/Pictures/Multi* /sdcard/Download/Multi* -type f 2>/dev/null || true').split('\n').filter((f) => f && !f.includes('.pending'));

try {
  await ate(() => registro.includes('pronto'), 'servidor');
  adb('reverse', `tcp:${SITE}`, `tcp:${SITE}`);
  const regras = `MAP picsart.com:443 127.0.0.1:${SITE},MAP *.picsart.com:443 127.0.0.1:${SITE}`;
  const opcoes = path.join(saida, 'webview-command-line');
  fs.writeFileSync(opcoes, `_ --ignore-certificate-errors --host-resolver-rules="${regras}"\n`);
  adb('push', opcoes, '/data/local/tmp/webview-command-line');
  sh('rm -rf "/sdcard/Pictures/Multi PicsArt" "/sdcard/Download/Multi PicsArt"; settings put system accelerometer_rotation 0; settings put system user_rotation 0; logcat -b crash -c');
  try { adb('uninstall', APP); } catch { /* não estava instalado */ }
  adb('install', '-g', apk);
  sh(`cmd locale set-app-locales ${APP} --locales pt-BR`);

  console.log(abrir().split('\n').filter((l) => /TotalTime/.test(l)).join(' '), 'ms para abrir');
  let t = await pagina();
  confere('site no formato de celular', (await t.js('document.documentElement.clientWidth')) < 500, await t.js('document.documentElement.clientWidth'));
  confere('site em português', /^pt/.test(await t.js('window.primeiraLingua')), await t.js('window.primeiraLingua'));
  await dormir(800); foto('1-aberto');

  await t.js("document.querySelector('#u').value='conta_um'");
  await tocarSel(t, '#entrar');
  confere('mostra quem entrou e o saldo', await achar(/conta_um.*1\.239/s).then(() => true, () => false), pecas().map((p) => p.texto).filter(Boolean).slice(0, 12).join(' | '));

  // Foto aberta: os originais saem inteiros, e não a prévia.
  await tocarSel(t, '#g-grande');
  await ate(() => t.js('!!document.querySelector("#aberta")'), 'foto aberta');
  await dormir(900); foto('2-foto');
  await tocarSombra(t, /^Copiar original$/);
  const original = crypto.createHash('sha256').update(fs.readFileSync(path.join(sim, 'grande.jpg'))).digest('hex');
  const copiado = () => sh(`run-as ${APP} sh -c 'sha256sum cache/originais/*/*' 2>/dev/null || true`);
  confere('copia o original, byte por byte', await ate(() => copiado().includes(original), 'cópia', 25000).then(() => true, () => false), copiado());
  await dormir(500); foto('3-copiado');
  for (const [rotulo, fim, marca] of [[/^Original/, 'jpg', null], [/^PNG/, 'png', '89504e47'], [/^WebP/, 'webp', '52494646'], [/^PDF/, 'pdf', '25504446'], [/^JPEG XL/, 'jxl', '']]) {
    const antes = guardados();
    await tocarSel(t, '[data-testid=generation-download-options]');
    await dormir(400);
    if (fim === 'jpg') foto('4-formatos');
    await tocarSombra(t, rotulo);
    const novo = await ate(() => guardados().find((f) => !antes.includes(f) && f.endsWith('.' + fim)), 'arquivo ' + fim, 60000).catch(() => null);
    if (!novo) { confere('baixa em ' + fim, false, guardados().join(' | ')); continue; }
    const aviso = await ate(async () => (await t.sombra()).find((x) => x.tag === 'DIV' && /^(Salvo na galeria|Arquivo salvo em Downloads)/.test(x.texto))?.texto, 'aviso', 5000).catch(() => '');
    const inicio = sh(`head -c 4 "${novo}" | xxd -p`), soma = fim === 'jpg' ? sh(`sha256sum "${novo}"`).slice(0, 64) : '';
    confere('baixa em ' + fim, fim === 'jpg' ? soma === original : fim === 'jxl' ? /^(ff0a|0000)/.test(inicio) : inicio.startsWith(marca), inicio);
    const embaixo = /pdf|jxl/.test(fim);
    confere(`${fim} vai para o lugar certo, e o aviso diz qual`, novo.includes(embaixo ? '/Download/' : '/Pictures/') && aviso.startsWith(embaixo ? 'Arquivo salvo em Downloads' : 'Salvo na galeria'), novo + ' | ' + aviso);
    await ate(async () => !(await t.sombra()).some((x) => x.tag === 'DIV' && x.texto.startsWith(aviso)), 'aviso sair', 9000).catch(() => {});
  }
  await tocarSel(t, '[data-testid=generation-use-menu]'); await dormir(500); foto('5-usar'); await tocarSombra(t, /^Compartilhar/);
  confere('compartilhar abre a folha do Android', await ate(() => /Chooser|intentresolver/i.test(sh('dumpsys activity activities | grep -E "ResumedActivity" || true')), 'folha', 8000).then(() => true, () => false));
  await dormir(800); foto('5-folha-do-android'); await voltar();
  t.fechar(); t = await pagina();
  await voltar();
  confere('voltar fecha a foto, e não o app', await ate(() => t.js('!document.querySelector("#aberta")'), 'fechar', 5000).then(() => true, () => false));

  // Prompts, na folha que sobe.
  await tocar(/^Prompts, blocos, perfis e fotos$/);
  await dormir(900); foto('6-prompts');
  const abas = pecas();
  const ultima = abas.find((p) => p.texto === 'Fotos');
  sh(`input swipe ${Math.round(ultima.x)} ${Math.round(ultima.y)} 100 ${Math.round(ultima.y)} 300`); await dormir(600);
  abas.push(...pecas());
  confere('folha com as cinco abas', ['Prompts', 'Blocos', 'Perfis', 'Fotos', 'Histórico'].every((x) => abas.some((p) => p.texto === x)), abas.map((p) => p.texto).filter(Boolean).join(' | '));
  await voltar();
  confere('voltar fecha a folha', !pecas().some((p) => p.texto === 'Blocos'));

  // Segunda conta: outro perfil de navegador, sem o login da primeira.
  await tocar(/^Adicionar conta|^Acrescentar|^Nova conta/);
  const duas = await ate(async () => { const p = await paginas(); return p.length === 2 && p; }, 'segunda página', 40000);
  const quem = [];
  for (const p of duas) { const x = await ligar(p); await ate(() => x.js('!!document.querySelector("#quem")'), 'segunda pronta', 30000); quem.push(await x.js("document.querySelector('#quem').textContent")); x.fechar(); }
  confere('cada conta com o próprio login', quem.sort().join() === ',@conta_um', quem.join());
  await dormir(1500); foto('7-duas');
  await tocar(/conta_um/);
  t.fechar(); t = await ligar((await ate(async () => { for (const p of await paginas()) { const x = await ligar(p); const s = await x.js("document.querySelector('#quem')?.textContent"); x.fechar(); if (s === '@conta_um') return [p]; } }, 'primeira conta'))[0]);

  // Girar e abrir o dobrável não recarregam a página.
  await t.js('window.marca=1');
  sh('settings put system user_rotation 1'); await dormir(2500); foto('8-deitado');
  confere('deitado: página larga, sem recarregar', await t.js('window.marca===1 && innerWidth > innerHeight'), await t.js('[window.marca,innerWidth,innerHeight].join()'));
  sh('settings put system user_rotation 0'); await dormir(1500);
  sh('wm size 1840x2208; wm density 340'); await dormir(3000); foto('9-dobravel');
  confere('dobrável aberto: painel ao lado, sem recarregar', await t.js('window.marca===1') && pecas().some((p) => p.texto === 'Blocos'));
  sh('wm size reset; wm density reset'); await dormir(2500);

  // Fechar de vez e abrir de novo: login e contas continuam.
  t.fechar();
  sh(`am force-stop ${APP}`); await dormir(800); abrir();
  t = await pagina();
  confere('ao abrir de novo, a conta continua logada', (await ate(() => t.js("document.querySelector('#quem').textContent"), 'quem')) === '@conta_um');
  confere('e a segunda conta continua na lista', pecas().filter((p) => /conta_um|Conta 2/.test(p.texto)).length >= 2, pecas().map((p) => p.texto).filter(Boolean).slice(0, 10).join(' | '));
  confere('Generate nunca foi apertado', (await t.js('window.gerados.length')) === 0);
  confere('nenhum cookie saiu com os originais', !registro.includes('COOKIE'));
  const quedas = sh('logcat -b crash -d').split('\n').filter((l) => /FATAL|multipicsart/.test(l));
  confere('nenhuma queda', !quedas.length, quedas.slice(0, 4).join('\n'));
} catch (e) {
  falhas++; console.log('FALHA', e.stack); try { foto('erro'); console.log(pecas().map((p) => p.texto).filter(Boolean).slice(0, 30).join(' | ')); } catch { /* sem aparelho */ }
} finally {
  try { sh('rm -f /data/local/tmp/webview-command-line; wm size reset; wm density reset; settings put system user_rotation 0'); } catch { /* sem aparelho */ }
  servidor.kill();
  console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
  process.exit(falhas ? 1 : 0);
}
