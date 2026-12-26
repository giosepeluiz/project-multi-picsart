// Atualização da versão portátil, de ponta a ponta: servidor local, assinatura, troca do programa e reabertura.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { assinar, novaChave, textoDaPublica } from '../../ferramentas/assinatura.mjs';
import { ate, dormir, ligar, telas } from './cdp.mjs';

const PORTA = Number(process.env.MP_PORTA || 9333), LOJA = PORTA - 700;
const chave = novaChave(), outra = novaChave();
process.env.MP_ATUALIZAR_DE = `http://127.0.0.1:${LOJA}`;
process.env.MP_ATUALIZAR_CHAVE = textoDaPublica(chave);
const { abrir, confere, emPortugues, exe, falhou, saida, terminar } = await import('./preparar.mjs');

// O pacote é o próprio programa com uma marca no fim: roda igual e dá para saber qual ficou.
const original = fs.readFileSync(exe), pasta = path.dirname(exe);
const empacotar = (marca) => {
  const d = path.join(pasta, 'pacote-' + marca, 'Multi PicsArt'), zip = path.join(pasta, `pacote-${marca}.zip`);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'Multi PicsArt.exe'), Buffer.concat([original, Buffer.from(marca)]));
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -LiteralPath '${d}' -DestinationPath '${zip}' -CompressionLevel Fastest`]);
  return fs.readFileSync(zip);
};
const pacotes = { UM: empacotar('UM'), DOIS: empacotar('DOIS') };
let resposta = null, caiu = false, pedidos = [];
const loja = http.createServer((req, res) => {
  pedidos.push(req.url);
  if (caiu) return req.socket.destroy();
  const p = pacotes[req.url.slice(1, -4)];
  if (p) res.writeHead(200, { 'content-length': p.length }).end(p);
  else if (req.url === '/latest.json' && resposta) res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(resposta));
  else res.writeHead(404).end();
}).listen(LOJA, '127.0.0.1');
const versao = (version, { marca = 'UM', com = chave, assinada = version, url = `http://127.0.0.1:${LOJA}/${marca}.zip` } = {}) => ({
  version, notes: '• Faixa das etiquetas na grade\n• Idioma do PicsArt com a conta conectada', platforms: { 'windows-x86_64-portable': { url, signature: assinar(com, pacotes[marca], marca + '.zip', assinada) } },
});
const marcaDoExe = () => fs.readFileSync(exe).subarray(original.length).toString();

try {
  resposta = versao('0.0.1');
  await abrir();
  let { barra } = await import('./preparar.mjs');
  await emPortugues();
  const fase = async () => (await barra.js('__TAURI_INTERNALS__.invoke("estado")')).atualizacao;
  const espera = (f, ms = 20000) => ate(async () => (await fase()).fase === f, 'fase ' + f, ms).then(() => true, () => false);
  const foto = async (n) => fs.writeFileSync(path.join(saida, `at-${n}.png`), await barra.foto());
  confere('ao abrir, sabe que está em dia', await espera('emDia'), JSON.stringify(await fase()));
  await barra.clicar('#abrir-config');
  await barra.js('[...document.querySelectorAll("#categorias button")].find(b=>b.innerText==="Atualizações").click()');
  await dormir(300); await foto('em-dia');
  await barra.clicar('#atualizar');
  confere('dá para desligar a automática', await ate(() => barra.js('document.querySelector("#atualizar").ariaChecked==="false"'), 'desligada', 4000).then(() => true, () => false));

  // Nada que não venha assinado, com a versão certa e do endereço certo, entra.
  const tentar = async (nome, r) => {
    resposta = r;
    await barra.clicar('#botao-versao');
    await ate(async () => ['falhou', 'nova', 'emDia'].includes((await fase()).fase), nome, 20000);
    if ((await fase()).fase === 'nova') { await barra.clicar('#botao-versao'); await ate(async () => !['nova', 'baixando'].includes((await fase()).fase), nome, 30000); }
    const f = (await fase()).fase;
    confere(nome, f === 'falhou' && !fs.existsSync(path.join(pasta, 'dados/atualizacao/pacote')) && marcaDoExe() === '', f);
  };
  await tentar('recusa assinatura de outra chave', versao('9.9.9', { com: outra }));
  await foto('falhou');
  await tentar('recusa versão antiga anunciada como nova', versao('9.9.9', { assinada: '0.5.0' }));
  await tentar('recusa arquivo de outro endereço', versao('9.9.9', { url: `http://localhost:${LOJA}/UM.zip` }));
  caiu = true;
  await tentar('internet fora do ar não atrapalha', null);
  caiu = false;
  await barra.clicar('#botao-versao');
  confere('sem nenhuma versão publicada, está em dia', await espera('emDia'));

  resposta = { ...versao('9.9.9'), platforms: {} };
  await barra.clicar('#botao-versao');
  confere('versão sem arquivo para esta cópia não é oferecida', await espera('emDia'));

  resposta = versao('9.9.9');
  await barra.clicar('#botao-versao');
  confere('desligada, só avisa', await espera('nova') && !fs.existsSync(path.join(pasta, 'dados/atualizacao/pacote')));
  confere('ponto no botão de configurações', await barra.js('document.querySelector("#abrir-config").matches(".tem-nova")'));
  await foto('nova');
  await barra.clicar('#botao-versao');
  confere('baixa e confere', await espera('pronta', 40000));
  await foto('pronta');
  confere('nada muda antes de fechar', marcaDoExe() === '');

  // Reiniciar e atualizar: este processo sai, o novo abre com o programa trocado.
  const { app } = await import('./preparar.mjs');
  const saiu = new Promise((r) => app.on('exit', r));
  await barra.js('document.querySelector("#botao-versao").click()');
  confere('o app fecha para atualizar', await Promise.race([saiu.then(() => true), dormir(15000).then(() => false)]));
  barra = await ligar(await ate(async () => (await telas(PORTA)).find((t) => t.url.includes('tauri.localhost')), 'app de volta', 30000));
  await ate(() => barra.js('!!document.querySelector(".conta")'), 'barra de volta');
  confere('abriu de novo com o programa trocado', marcaDoExe() === 'UM', marcaDoExe());
  // A marca não muda o número da versão: para o app, a 9.9.9 "não entrou".
  confere('avisa quando a versão não entrou', (await fase()).incompleta === '9.9.9', JSON.stringify(await fase()));
  resposta = versao('9.9.10', { marca: 'DOIS' });
  await ate(async () => ['nova', 'pronta'].includes((await fase()).fase), 'nova', 20000).catch(() => {});
  confere('sobras da troca são apagadas', !fs.existsSync(exe + '.antigo') && !fs.existsSync(exe + '.novo'));

  // Automática: baixa sozinha e só troca quando a pessoa fecha, sem abrir de novo.
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"atualizar",valor:"sim"})');
  await barra.js('__TAURI_INTERNALS__.invoke("atualizacao_procurar")');
  confere('automática baixa sozinha', await espera('pronta', 40000));
  await barra.clicar('#abrir-config'); await dormir(400); await foto('incompleta');
  await barra.clicar('[data-janela=fechar]').catch(() => {});
  const fechou = await ate(async () => (await telas(PORTA).catch(() => null)) === null, 'fechado', 15000).then(() => true, () => false);
  await dormir(1500);
  confere('ao fechar, troca e não abre de novo', fechou && marcaDoExe() === 'DOIS' && (await telas(PORTA).catch(() => null)) === null, marcaDoExe());
  confere('só conversou com o endereço das versões', pedidos.every((u) => /^\/(latest\.json|UM\.zip|DOIS\.zip)$/.test(u)));
} catch (e) { falhou(e.stack); } finally { loja.close(); terminar(); }
