// O app Android num aparelho ou emulador de verdade, com o site simulado. Uso: node celular.mjs <app-debug.apk> <pasta-com-cert-e-imagens> <pasta-de-saida>
// Precisa do `adb` ligado a um só aparelho, com Android de testes (os de emulador servem): só ele deixa trocar o endereço do site.
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, porDica, telas } from './cdp.mjs';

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
const guardados = () => sh('find /sdcard/Pictures/Multi* /sdcard/Download/Multi* -type f 2>/dev/null || true').split(/\r?\n/).filter((f) => f && !f.includes('.pending'));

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
    // O arquivo aparece antes do aviso: o Android ainda o examina para a galeria, e só então responde.
    const aviso = await ate(async () => (await t.sombra()).find((x) => x.tag === 'DIV' && /^(Salvo na galeria|Arquivo salvo em Downloads)/.test(x.texto))?.texto, 'aviso', 20000).catch(() => '');
    const inicio = sh(`head -c 4 "${novo}" | xxd -p`), soma = fim === 'jpg' ? sh(`sha256sum "${novo}"`).slice(0, 64) : '';
    confere('baixa em ' + fim, fim === 'jpg' ? soma === original : fim === 'jxl' ? /^(ff0a|0000)/.test(inicio) : inicio.startsWith(marca), inicio);
    const embaixo = /pdf|jxl/.test(fim);
    confere(`${fim} vai para o lugar certo, e o aviso diz qual`, novo.includes(embaixo ? '/Download/' : '/Pictures/') && aviso.startsWith(embaixo ? 'Arquivo salvo em Downloads' : 'Salvo na galeria'), novo + ' | ' + aviso);
    await ate(async () => !(await t.sombra()).some((x) => x.tag === 'DIV' && x.texto.startsWith(aviso)), 'aviso sair', 9000).catch(() => {});
  }
  // Reduzido: a seta do Copiar e a linha do Download, com a medida final antes do toque.
  const botoes = async () => (await t.sombra()).filter((x) => x.tag === 'BUTTON').map((x) => x.texto);
  await tocarNaPagina(t, ...(await porDica(t, 'Copiar reduzido')));
  await dormir(600); foto('4-reduzido');
  confere('copiar reduzido mostra as medidas', await botoes().then((l) => ['10% menor 8986 × 5990', '25% menor 7488 × 4992', '50% menor 4992 × 3328', 'Outro tamanho'].every((x) => l.includes(x))), (await botoes()).join(' | '));
  const antesDoToque = copiado();
  await tocarSombra(t, /^50% menor/);
  await ate(async () => (await t.sombra()).some((x) => x.tag === 'DIV' && x.texto.startsWith('Imagem reduzida copiada 4992 × 3328 px')), 'aviso da cópia reduzida', 30000);
  confere('só reduz depois do toque', !antesDoToque.includes('4992x3328') && copiado().includes('4992x3328.jpg'), copiado());
  await dormir(300); foto('4-reduzido-copiado');
  await tocarSombra(t, /^Copiar original$/);
  confere('copiar original continua inteiro depois de reduzir', await ate(async () => (await t.sombra()).some((x) => x.tag === 'DIV' && /9984 × 6656/.test(x.texto)), 'aviso', 15000).then(() => true, () => false));
  const antesDeReduzir = guardados();
  await tocarSel(t, '[data-testid=generation-download-options]');
  await tocarSombra(t, /^Baixar reduzido$/);
  await dormir(500); foto('4-baixar-reduzido');
  await tocarSombra(t, /^Outro tamanho/);
  await dormir(500); foto('4-outro-tamanho');
  await tocarSombra(t, /^Baixar 5990 × 3994$/);
  const menor = await ate(() => guardados().find((f) => !antesDeReduzir.includes(f)), 'arquivo reduzido', 60000);
  const j = execFileSync(ADB, ['exec-out', `cat "${menor}"`], { maxBuffer: 1 << 28 });
  let i = 2; while (![0xc0, 0xc2].includes(j[i + 1])) i += 2 + j.readUInt16BE(i + 2);
  confere('baixa reduzido na medida mostrada, com ela no nome', j.readUInt16BE(i + 7) === 5990 && j.readUInt16BE(i + 5) === 3994 && menor.endsWith(' 5990x3994.jpg'), menor);
  await dormir(500); foto('4-reduzido-salvo');

  await tocarSel(t, '[data-testid=generation-use-menu]'); await dormir(500); foto('5-usar'); await tocarSombra(t, /^Compartilhar/);
  confere('compartilhar abre a folha do Android', await ate(() => /Chooser|intentresolver/i.test(sh('dumpsys activity activities | grep -E "ResumedActivity" || true')), 'folha', 8000).then(() => true, () => false));
  await dormir(800); foto('5-folha-do-android'); await voltar();
  t.fechar(); t = await pagina();
  await voltar();
  confere('voltar fecha a foto, e não o app', await ate(() => t.js('!document.querySelector("#aberta")'), 'fechar', 5000).then(() => true, () => false));

  // A outra tela de foto do site no celular: uma folha, com os três pontos sempre no alto e sem seta de formatos.
  await t.js("versao='folha'");
  await tocarSel(t, '#g-grande');
  await ate(async () => (await botoes()).includes('Copiar original'), 'copiar na folha', 15000);
  await dormir(600); foto('5-foto-folha');
  await tocarSel(t, '[data-testid=three-dot-button]');
  const pontos = () => t.js("!!document.querySelector('[data-testid=dropdown-item]')"), aberta = () => t.js('!!document.querySelector("#aberta")');
  await ate(pontos, 'menu dos três pontos', 5000);
  await voltar();
  confere('voltar fecha só o menu dos três pontos', await ate(async () => !(await pontos()), 'menu fechar', 5000).then(aberta, () => false));
  const antesDaFolha = guardados();
  await t.js("document.querySelector('[data-testid=generation-download]').scrollIntoView({block:'center'})"); await dormir(300);
  await tocarSel(t, '[data-testid=generation-download]');
  await dormir(500); foto('5-folha-formatos');
  await tocarSombra(t, /^Original/);
  const daFolha = await ate(() => guardados().find((f) => !antesDaFolha.includes(f)), 'original pela folha', 30000).catch(() => '');
  confere('na folha, o Download também leva o original', !!daFolha && sh(`sha256sum "${daFolha}"`).slice(0, 64) === original && (await t.js('baixouSite')) === 0, daFolha);
  await voltar();
  confere('voltar fecha a folha da foto', await ate(async () => !(await aberta()), 'fechar', 5000).then(() => true, () => false));

  // Vídeo: sem Copiar, e quem baixa é o Android. Ele não passa pelo site simulado: só com um vídeo público de verdade em MP_FILME.
  await t.js('abrirVideo()');
  await ate(async () => !(await botoes()).includes('Copiar original'), 'vídeo sem copiar', 5000);
  await dormir(600); foto('5-video');
  confere('no vídeo, o destaque é o Download', (await t.js("getComputedStyle(document.querySelector('[data-testid=generation-download]')).backgroundColor")) === 'rgb(255, 71, 255)');
  if (process.env.MP_FILME) {
    const antes = guardados(), certo = Number((await fetch(process.env.MP_FILME, { method: 'HEAD' })).headers.get('content-length'));
    await tocarSel(t, '[data-testid=generation-download]');
    const filme = await ate(() => guardados().find((f) => !antes.includes(f) && f.endsWith('.mp4') && Number(sh(`stat -c %s "${f}"`)) === certo), 'vídeo em Downloads', 60000).catch(() => '');
    confere('o vídeo original vai inteiro para Downloads', filme.includes('/Download/'), guardados().join(' | '));
    foto('5-video-baixado');
  }
  await voltar();
  confere('voltar fecha o vídeo', await ate(() => t.js("!document.querySelector('[data-testid=file-preview-root]')"), 'fechar', 5000).then(() => true, () => false));

  // Câmera: a foto entra no espaço escolhido, reta e sem os dados do aparelho.
  const naPasta = () => sh(`run-as ${APP} sh -c 'ls cache/referencias' 2>/dev/null || true`);
  const recebida = (n, ms = 30000) => ate(async () => (await t.js('recebidas.length')) >= n && t.js(`recebidas[${n - 1}]`), 'referência ' + n, ms).catch(() => ({}));
  const avisoDaPagina = (re) => ate(async () => (await t.sombra()).some((x) => x.tag === 'DIV' && re.test(x.texto)), 'aviso ' + re, 15000).then(() => true, () => false);
  await tocar(/^Câmera e galeria$/);
  await achar(/^Tirar foto$/, 30000); await dormir(2500); foto('10-camera');
  const controles = pecas().map((p) => p.texto).filter(Boolean);
  confere('câmera com flash, temporizador, grade, formato e troca', ['Flash desligado', 'Temporizador desligado', 'Grade desligada', 'Formato 4:3', 'Trocar de câmera', 'Escolher da galeria', 'Vídeo'].every((x) => controles.includes(x)), controles.join(' | '));
  await tocar(/^Grade desligada$/); await tocar(/^Flash desligado$/); await tocar(/^Formato 4:3$/); await tocar(/^Formato 16:9$/); foto('10-camera-quadrada');
  confere('flash e formato mudam', !!(await achar(/^Flash automático$/, 5000).catch(() => 0)) && !!(await achar(/^Formato 1:1$/, 5000).catch(() => 0)));
  await tocar(/^Formato 1:1$/);
  await tocar(/^Tirar foto$/);
  await achar(/^Usar$/, 30000); await dormir(900); foto('10-revisao');
  confere('escolhe onde usar', ['Início', 'Imagem de referência'].every((x) => pecas().some((p) => p.texto === x)), pecas().map((p) => p.texto).filter(Boolean).join(' | '));
  await tocar(/^Usar$/);
  let r = await recebida(1);
  confere('a foto chega de pé, no espaço de imagem e sem dados da câmera', r.id === 'ref:imageUrls:0' && r.a > r.w && r.tipo === 'image/jpeg' && !r.exif, JSON.stringify(r));
  confere('a página avisa que a referência entrou', await avisoDaPagina(/^Referência no campo/));
  await dormir(400); foto('10-no-campo');
  confere('o arquivo temporário some', await ate(() => !naPasta(), 'pasta vazia', 6000).then(() => true, () => false), naPasta());

  // Botão de volume, a outra câmera e o vídeo.
  await t.js('delete cheios["ref:imageUrls:0"];pintaEspacos()');
  await tocar(/^Câmera e galeria$/);
  await achar(/^Tirar foto$/, 30000);
  await tocar(/^Trocar de câmera$/); await dormir(2500);
  sh('input keyevent 24');
  confere('o volume tira a foto, também na câmera da frente', await achar(/^Repetir$/, 30000).then(() => true, () => false), pecas().map((p) => p.texto).filter(Boolean).join(' | '));
  await tocar(/^Repetir$/);
  await tocar(/^Vídeo$/); await dormir(2500); foto('10-video');
  await tocar(/^Gravar vídeo$/); await dormir(3000); foto('10-gravando');
  confere('mostra o tempo e o limite do modelo', pecas().some((p) => /^0:0\d \/ 0:12$/.test(p.texto)), pecas().map((p) => p.texto).filter(Boolean).join(' | '));
  await tocar(/^Parar a gravação$/);
  await achar(/^Usar$/, 20000); await dormir(1200); foto('10-video-revisao');
  await tocar(/^Usar$/);
  r = await recebida(2, 60000);
  confere('o vídeo chega no espaço de vídeo', r.id === 'ref:videoUrls:0' && r.tipo === 'video/mp4' && r.bytes > 10000, JSON.stringify(r));

  // Galeria: o arquivo da pessoa vai como está.
  adb('push', path.join(sim, 'previa.png'), '/sdcard/Pictures/referencia-teste.png');
  sh('touch /sdcard/Pictures/referencia-teste.png'); // a mais nova vem primeiro na galeria
  sh('content call --uri content://media --method scan_volume --arg external_primary');
  await t.js("for(const k in cheios)delete cheios[k];pintaEspacos()");
  await tocar(/^Câmera e galeria$/); await tocar(/^Escolher da galeria$/, 30000);
  await tocar(/^(Photo|Foto|Media|Mídia)\b.*\d/, 20000);
  await achar(/^Usar$/, 30000); await dormir(700); foto('10-galeria');
  await tocar(/^Usar$/);
  r = await recebida(3);
  confere('a imagem da galeria chega byte por byte', r.h === crypto.createHash('sha256').update(fs.readFileSync(path.join(sim, 'previa.png'))).digest('hex') && r.tipo === 'image/png', JSON.stringify(r));
  sh('rm -f /sdcard/Pictures/referencia-teste.png');

  // Cancelar e modelo sem espaço.
  await t.js("for(const k in cheios)delete cheios[k];pintaEspacos();demora=20000");
  await tocar(/^Câmera e galeria$/); await tocar(/^Tirar foto$/, 30000); await tocar(/^Usar$/, 30000);
  await tocarSombra(t, /^Cancelar$/);
  confere('cancelar fecha a janela do site', (await avisoDaPagina(/^Envio cancelado/)) && !(await t.js("!!document.querySelector('[data-testid=media-picker]')")) && (await t.js('recebidas.length')) === 3);
  await t.js('semEspacos=true;pintaEspacos()');
  await tocar(/^Câmera e galeria$/);
  confere('modelo sem espaço: explica', await achar(/^Não há lugar para referência agora$/, 20000).then(() => true, () => false)); foto('10-sem-espaco');
  await tocar(/^Voltar ao PicsArt$/);
  await t.js('semEspacos=false;demora=400;pintaEspacos()');
  await tocar(/^Câmera e galeria$/); await achar(/^Tirar foto$/, 30000);
  sh('settings put system user_rotation 1'); await dormir(3000); foto('10-camera-deitada');
  confere('deitada, os botões continuam à vista', ['Tirar foto', 'Trocar de câmera', 'Escolher da galeria', 'Fechar'].every((x) => pecas().some((p) => p.texto === x && p.a > 0)), pecas().map((p) => p.texto).filter(Boolean).join(' | '));
  sh('settings put system user_rotation 0'); await dormir(2000);
  await voltar();
  confere('voltar fecha a câmera', !pecas().some((p) => p.texto === 'Tirar foto'));

  // Prompts, na folha que sobe.
  await tocar(/^Prompts, blocos, perfis e fotos$/);
  await dormir(900); foto('6-prompts');
  const abas = pecas();
  const ultima = abas.find((p) => p.texto === 'Fotos');
  sh(`input swipe ${Math.round(ultima.x)} ${Math.round(ultima.y)} 100 ${Math.round(ultima.y)} 300`); await dormir(600);
  abas.push(...pecas());
  confere('folha com as cinco abas', ['Prompts', 'Blocos', 'Perfis', 'Fotos', 'Histórico'].every((x) => abas.some((p) => p.texto === x)), abas.map((p) => p.texto).filter(Boolean).join(' | '));
  // Blocos: juntar dois, contar e tirar todos.
  sh(`input swipe 100 ${Math.round(ultima.y)} ${Math.round(ultima.x)} ${Math.round(ultima.y)} 300`); await dormir(600);
  await t.js("document.querySelector('#editor').textContent='um gato';leu()");
  await tocar(/^Blocos$/);
  // O site simulado abre em vídeo: os movimentos vêm primeiro. Dois do mesmo tipo pedem o alerta.
  await tocar(/^Câmera parada/);
  confere('um bloco escolhido', await achar(/^1 bloco escolhido$/).then(() => true, () => false));
  await tocar(/^Aproximação/);
  confere('dois blocos escolhidos', await achar(/^2 blocos escolhidos$/).then(() => true, () => false));
  confere('dois do mesmo tipo dão alerta', await achar(/Câmera parada e Aproximação são do mesmo tipo/).then(() => true, () => false), pecas().map((p) => p.texto).filter(Boolean).slice(-8).join(' | '));
  const comBlocos = await t.js("document.querySelector('#editor').textContent");
  confere('os textos se juntam no prompt', comBlocos.startsWith('um gato, ') && comBlocos.length > 200, comBlocos);
  await tocar(/^2 blocos escolhidos$/); await dormir(500); foto('6-escolhidos');
  await tocar(/^Tirar todos$/);
  confere('tirar todos devolve o texto da pessoa', await ate(async () => (await t.js("document.querySelector('#editor').textContent")) === 'um gato', 'texto', 5000).then(() => true, () => false));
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
