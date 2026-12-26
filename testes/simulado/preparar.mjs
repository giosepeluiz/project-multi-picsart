// Liga o servidor simulado e o app, e guarda as peças que os testes usam.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';

export const [exe, sim, saida] = process.argv.slice(2).map((p) => path.resolve(p));
// Outras portas (e outra identidade do app) permitem rodar dois testes ao mesmo tempo.
export const PORTA = Number(process.env.MP_PORTA || 9333);
const SITE = PORTA - 890;
export const aqui = import.meta.dirname;
let falhas = 0;
export const falhou = (texto) => { falhas++; console.log('FALHA', texto); };
export const confere = (nome, ok, extra = '') => { if (!ok) falhas++; console.log(ok ? 'ok   ' : 'FALHA', nome, extra); };
export const salvar = async (t, nome) => fs.writeFileSync(path.join(saida, nome + '.png'), await t.foto());

const servidor = spawn(process.execPath, [path.join(aqui, 'servidor.mjs'), sim, String(SITE)]);
let registro = '';
export const doServidor = () => registro;
servidor.stdout.on('data', (d) => { registro += d; });
await ate(() => registro.includes('pronto'), 'servidor');

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORTA} --remote-allow-origins=* --ignore-certificate-errors --host-resolver-rules="MAP picsart.com:443 127.0.0.1:${SITE},MAP *.picsart.com:443 127.0.0.1:${SITE}"` };
export let app, barra;
export const abrir = async () => {
  app = spawn(exe, [], { env });
  app.stderr.on('data', (d) => process.stdout.write('app: ' + d));
  barra = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('tauri.localhost')), 'barra', 30000));
  await ate(() => barra.js('!!document.querySelector(".conta")'), 'contas na barra');
};
/** Põe o app em português e espera o site, que recarrega se já tinha lido outro idioma. */
export const emPortugues = async () => {
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  let visto = 'nenhuma tela do site';
  await ate(async () => {
    const t = await ligar((await telas(PORTA)).find((x) => x.url.includes('picsart.com')));
    try {
      visto = await t.js("JSON.stringify([window.primeiraLingua, document.readyState, !!document.querySelector('#g-grande'), !!window.__multiPicsart, !document.querySelector('[data-mp-carregando]')])");
      return /^\["pt[^"]*","complete",true,true,true\]$/.test(visto);
    } finally { t.fechar(); }
  }, 'site em português').catch((e) => { throw new Error(`${e.message} ${visto}`); });
};
export const fechar = async () => { const fim = new Promise((r) => app.on('exit', r)); await barra.clicar('[data-janela=fechar]').catch(() => {}); await Promise.race([fim, dormir(8000).then(() => { throw new Error('não fechou'); })]); };
/** Abre uma categoria das Configurações pelo nome: a posição muda quando entra uma nova. */
export const categoria = async (nome) => {
  const n = await barra.js(`[...document.querySelectorAll('#categorias button')].findIndex((b) => b.textContent === ${JSON.stringify(nome)}) + 1`);
  if (!n) throw new Error('sem a categoria ' + nome);
  await barra.clicar(`#categorias button:nth-child(${n})`);
};
const vistas = new Set();
// Espera o carregamento sair da frente; antes disso, entrega a tela a quem quiser olhar.
export const telaNova = async (durante) => { const a = await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('picsart.com') && !vistas.has(t.id)), 'tela da conta'); vistas.add(a.id); const t = await ligar(a); await ate(() => t.js('!!document.querySelector("#g-grande") && !!window.__multiPicsart'), 'site'); await durante?.(t); await ate(() => t.js('!document.querySelector("[data-mp-carregando]")'), 'carregamento sair', 12000); return t; };
export const entrar = async (t, nome) => { await t.clicar('#u'); await t.digitar(nome); await t.clicar('#entrar'); };
export const aviso = (t, inicio, ms) => ate(async () => (await t.sombra()).find((x) => x.tag === 'DIV' && x.texto.startsWith(inicio)), 'aviso ' + inicio, ms);
export const terminar = () => { app?.kill(); servidor.kill(); console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0); };
