// Sincronização de ponta a ponta: o app do PC de verdade e, do outro lado, o código do celular rodando pelo Gradle.
// Precisa do que `android/compilar.mjs` precisa. Uso: node testes/simulado/sincronia.mjs <app.exe> <sim> <pasta das fotos>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, dormir, ligar, telas } from './cdp.mjs';
import { abrir, aqui, barra, confere, emPortugues, falhou, fechar, PORTA, saida, salvar, terminar } from './preparar.mjs';

const invocar = (c, a = {}, onde = barra) => onde.js(`__TAURI_INTERNALS__.invoke(${JSON.stringify(c)},${JSON.stringify(a)}).catch(e=>'erro:'+e)`);
let celular, painel, site;
const prompt = async (titulo) => (await invocar('painel', {}, painel)).prompts.find((p) => p.titulo === titulo);
try {
  await abrir();
  await emPortugues();
  const tela = (parte) => ate(async () => (await telas(PORTA)).find((x) => x.url.includes(parte)), parte, 12000).then(ligar);
  site = await tela('picsart.com');
  await ate(() => site.js('document.readyState==="complete" && !!window.__multiPicsart && !document.querySelector("[data-mp-carregando]")'), 'site pronto');
  await site.tecla('ArrowUp', 'ArrowUp', 38, 2);
  painel = await tela('painel.html');
  await ate(() => painel.js('!!window.__TAURI_INTERNALS__ && document.readyState==="complete"'), 'painel pronto');
  const criado = await invocar('prompt_salvar', { conta: 1, prompt: { id: null, titulo: 'Do PC', texto: 'uma casa', perfil_id: null, categoria: null, favorito: false, valores: {} } }, painel);
  confere('prompt criado no PC', !String(criado).startsWith('erro'), criado);
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('innerHeight>300'), 'configurações');
  await barra.js('[...document.querySelectorAll("#categorias button")].find(b=>b.textContent==="Sincronização").click()');
  confere('vem desligada, sem ícone na barra', await barra.js('document.querySelector("#sincronia").ariaChecked==="false" && document.querySelector("#sinal-sincronia").hidden && !document.querySelector("#conectar-celular")'));
  await barra.clicar('#sincronia');
  await ate(() => barra.js('!!document.querySelector("#conectar-celular")'), 'ligada');
  await barra.clicar('#conectar-celular');
  await ate(() => barra.js('!!document.querySelector(".convite svg path")'), 'QR code');
  await salvar(barra, 'sinc-convite');
  confere('código em grupos, com o tempo que falta', await barra.js('/^([A-Z2-9]{5} ){3}[A-Z2-9]{5}$/.test(document.querySelector("#codigo").textContent) && /[45]:\\d\\d/.test(document.querySelector("#vale").textContent)'));
  const qr = path.join(saida, 'sinc-convite.png');

  // O celular
  let registro = '';
  celular = spawn(process.execPath, [path.join(aqui, '../../android/compilar.mjs'), '--offline', 'cleanTestDebugUnitTest', 'testDebugUnitTest', '--tests', '*PcDeVerdadeTest'], { env: { ...process.env, MP_QR: qr, MP_SEM_NATIVO: '1' } });
  celular.stdout.on('data', (d) => { registro += d; });
  celular.stderr.on('data', (d) => { registro += d; });
  const fim = new Promise((r) => celular.on('exit', r));
  const vivo = (f, o) => ate(async () => { if (celular.exitCode !== null) throw new Error('o celular parou'); return f(); }, o, 90000);
  await vivo(() => barra.js('!document.querySelector(".convite") && document.querySelectorAll(".aparelho").length===1'), 'celular na lista').catch((e) => { console.log(registro.slice(-3000)); throw e; });
  confere('avisa que conectou', await barra.js('/ conectado\\.$/.test(document.querySelector("#recado").textContent)'), await barra.js('document.querySelector("#recado").textContent'));
  await vivo(() => prompt('Do celular'), 'prompt do celular no PC');
  await ate(() => barra.js('document.querySelector("#sinal-sincronia").className==="icone certa"'), 'ícone com o certo');
  await salvar(barra, 'sinc-conectado');
  await barra.clicar('#fechar-config');
  await dormir(400);
  await salvar(barra, 'sinc-barra');
  confere('ícone na barra diz com quem sincronizou', await barra.js('!document.querySelector("#sinal-sincronia").hidden && document.querySelector("#sinal-sincronia").title.startsWith("Sincronizado com ")'));

  // Mudanças do PC para o celular.
  await invocar('definir', { chave: 'tema', valor: 'claro' });
  const doPc = await prompt('Do PC');
  await invocar('item_excluir', { conta: 1, tipo: 'prompts', id: doPc.id }, painel);
  await vivo(() => fs.existsSync(qr + '.pronto'), 'o celular recebeu e achou o PC de novo');
  await salvar(site, 'sinc-aviso');
  // Desconectar pelo ícone da barra.
  await barra.clicar('#sinal-sincronia');
  await ate(() => barra.js('innerHeight>300 && !!document.querySelector(".aparelho .pilula")'), 'aparelho');
  await dormir(300);
  await barra.clicar('.aparelho .pilula');
  await ate(() => barra.js('!!document.querySelector(".confirma .perigo")'), 'confirmação');
  await salvar(barra, 'sinc-desconectar');
  await barra.segurar('.confirma .perigo');
  confere('desconectar tira da lista e o ícone da barra', await ate(() => barra.js('!document.querySelector(".aparelho") && document.querySelector("#sinal-sincronia").hidden'), 'desconectado'));
  const saiu = await Promise.race([fim, dormir(40000)]);
  confere('o celular passou em tudo', saiu === 0, saiu === 0 ? '' : registro.slice(-2500));
  await barra.clicar('#sincronia');
  confere('desligar fecha a porta', await ate(async () => !(await invocar('sincronia_ver')).ligada, 'desligada'));
  await barra.clicar('#fechar-config');
  confere('sem erros nas telas', !barra.erros.length && !site.erros.length, [...barra.erros, ...site.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); await salvar(barra, 'falha').catch(() => {}); celular?.kill(); } finally { terminar(); }
