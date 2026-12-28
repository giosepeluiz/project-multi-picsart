// Apagar todos os dados: pede confirmação, reinicia o app e volta como no primeiro uso.
// Uso: node apagar.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, app, barra, confere, emPortugues, entrar, exe, falhou, PORTA, salvar, telaNova, terminar } from './preparar.mjs';

const dados = path.join(path.dirname(exe), 'dados');
const invocar = (t, c, d) => t.js(`__TAURI_INTERNALS__.invoke(${JSON.stringify(c)},${JSON.stringify(d ?? {})})`);

try {
  await abrir();
  const t1 = await telaNova();
  await emPortugues();
  await entrar(t1, 'conta_um');
  await invocar(barra, 'renomear', { id: 1, apelido: 'Antiga' });
  await invocar(barra, 'definir', { chave: 'tema', valor: 'claro' });
  await invocar(barra, 'sincronia_ligar', { ligada: true });
  fs.writeFileSync(path.join(dados, 'da-pessoa.txt'), 'fica');
  const sessoes = () => fs.readdirSync(path.join(dados, 'navegador', 'EBWebView')).filter((n) => /^[0-9a-f]{32}$/i.test(n) || n.startsWith('Profile') || n.startsWith('Default')).length;
  confere('há sessão gravada', fs.existsSync(path.join(dados, 'navegador')), String(sessoes()));

  await barra.clicar('#abrir-config');
  await ate(() => barra.js('innerHeight>300'), 'configurações');
  await dormir(300);
  await barra.js('[...document.querySelectorAll("#categorias button")].find(b=>b.textContent==="Seus dados").click()');
  await barra.clicar('#apagar-tudo');
  await ate(() => barra.js('!!document.querySelector(".confirma .perigo")'), 'confirmação');
  await salvar(barra, 'apagar-confirma');
  await barra.clicar('.confirma .pilula:nth-of-type(2)');
  await ate(() => barra.js('!document.querySelector(".confirma")'), 'desistiu');
  confere('cancelar não apaga nada', !fs.existsSync(path.join(dados, 'apagar-tudo')));

  await barra.clicar('#apagar-tudo');
  await ate(() => barra.js('!!document.querySelector(".confirma .perigo")'), 'confirmação');
  const saiu = new Promise((r) => app.on('exit', r));
  const ini = Date.now();
  await barra.segurar('.confirma .perigo', 300);
  confere('toque curto não apaga e explica', !fs.existsSync(path.join(dados, 'apagar-tudo')) && (await barra.js('document.querySelector("#recado").textContent')).startsWith('Segure'));
  barra.segurar('.confirma .perigo').catch(() => {}); // o app fecha no meio: a resposta não chega
  await saiu;
  const nova = await ligar(await ate(async () => (await telas(PORTA).catch(() => [])).find((t) => t.url.includes('tauri.localhost')), 'app de volta', 30000));
  await ate(() => nova.js('!!document.querySelector(".conta")'), 'contas na barra');
  console.log('      de volta em', Date.now() - ini, 'ms');
  const e = await invocar(nova, 'estado');
  confere('uma conta vazia', e.contas.length === 1 && !e.contas[0].apelido && !e.contas[0].nome, JSON.stringify(e.contas));
  confere('preferências de fábrica', e.tema === 'sistema');
  confere('sincronização desligada', !(await invocar(nova, 'sincronia_ver')).querida);
  confere('pedido cumprido', !fs.existsSync(path.join(dados, 'apagar-tudo')));
  confere('arquivo da pessoa ficou', fs.existsSync(path.join(dados, 'da-pessoa.txt')));
  const site = await telaNova();
  confere('saiu do PicsArt', !(await site.js('document.cookie + JSON.stringify(localStorage)')).includes('conta_um'));
  await salvar(nova, 'apagar-depois');
  await nova.clicar('[data-janela=fechar]').catch(() => {});
  await ate(async () => { try { await telas(PORTA); return false; } catch { return true; } }, 'fechar', 10000);
} catch (e) { falhou(e.stack); }
terminar();
