// Troca de idioma bem no começo da abertura, várias vezes: o PicsArt precisa abrir sempre no idioma novo, e parar de recarregar.
// Uso: node idioma.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida> [segundos]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';

const [exe, sim, saida] = process.argv.slice(2, 5).map((p) => path.resolve(p));
const FIM = Date.now() + Number(process.argv[5] || 50) * 1000, PORTA = Number(process.env.MP_PORTA || 9333), SITE = PORTA - 890;
const servidor = spawn(process.execPath, [path.join(import.meta.dirname, 'servidor.mjs'), sim, String(SITE)]);
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORTA} --remote-allow-origins=* --ignore-certificate-errors --host-resolver-rules="MAP picsart.com:443 127.0.0.1:${SITE},MAP *.picsart.com:443 127.0.0.1:${SITE}"` };
const doSite = async (js) => {
  const t = await ligar((await telas(PORTA)).find((x) => x.url.includes('picsart.com')));
  try { return await t.js(js); } finally { t.fechar(); }
};
const PRONTO = 'window.primeiraLingua?.startsWith("pt") && document.readyState==="complete" && !!window.__multiPicsart';
let certas = 0, falhas = 0;
await new Promise((r) => servidor.stdout.once('data', r));
while (Date.now() < FIM) {
  // Cada volta é um primeiro uso, numa pasta própria.
  const casa = path.join(saida, `idioma-${certas + falhas}`), app2 = path.join(casa, 'app.exe');
  fs.mkdirSync(path.join(casa, 'dados'), { recursive: true });
  fs.linkSync(exe, app2);
  const app = spawn(app2, [], { env }), fim = new Promise((r) => app.on('exit', r)), espera = Math.random() * 250 | 0;
  try {
    const barra = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('tauri.localhost')), 'barra'));
    await dormir(espera);
    await ate(() => barra.js('!!window.__TAURI_INTERNALS__ && __TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"}).then(()=>1)'), 'definir');
    await ate(() => doSite(PRONTO), 'site em português', 8000);
    await dormir(700);
    await doSite('window.marca=1');
    await dormir(700);
    if (!(await doSite('window.marca===1'))) throw new Error('continuou recarregando');
    // Uma tela que perdeu a troca ficava no idioma antigo para sempre, mesmo recarregando.
    await doSite('location.reload()').catch(() => {});
    await dormir(300);
    await ate(() => doSite(`!window.marca && ${PRONTO}`), 'português depois de recarregar', 4000);
    certas++;
  } catch (e) {
    falhas++;
    console.log('FALHA', `troca ${espera} ms depois da barra:`, e.message, await doSite('window.primeiraLingua').catch(() => ''));
  }
  app.kill();
  await fim;
  await ate(async () => !(await telas(PORTA).catch(() => null)), 'fechar', 5000).catch(() => {});
  await dormir(300);
}
servidor.kill();
console.log(falhas ? 'FALHA' : 'ok   ', `idioma certo em ${certas} de ${certas + falhas} aberturas`);
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo');
process.exit(falhas ? 1 : 0);
