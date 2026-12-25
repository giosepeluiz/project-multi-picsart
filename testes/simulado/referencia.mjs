// Seleção do Affinity como imagem de referência, com o Affinity de verdade aberto e o MCP ligado.
// Uso: node referencia.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ate, dormir } from './cdp.mjs';
import { af, criarCena, fecharCena } from './cena.mjs';
import { abrir, aviso, barra, confere, entrar, falhou, fechar, salvar, telaNova, terminar } from './preparar.mjs';

const sobras = () => fs.readdirSync(path.join(os.homedir(), 'Desktop')).filter((x) => x.startsWith('multi-picsart-temp-'));
let t;
// Outros testes podem estar com o foco: passar o mouse na barra faz a pergunta na hora.
const botao = async () => { await barra.mouse('mouseMoved', 700, 300, { button: 'none' }); await barra.js('document.querySelector("#barra").dispatchEvent(new PointerEvent("pointerenter"))'); await dormir(400); return barra.js('!document.querySelector("#do-affinity").hidden'); };
const trazer = async () => {
  const n = await t.js('coladas.length');
  await ate(botao, 'botão da seleção', 9000);
  const inicio = Date.now();
  await barra.clicar('#do-affinity');
  await ate(() => t.js(`coladas.length > ${n}`), 'imagem no campo', 30000);
  return { ...(await t.js('coladas.at(-1)')), ms: Date.now() - inicio };
};
const branco = (c) => c.slice(0, 3).every((v) => v > 250);

try {
  await criarCena('RGBA8');
  await abrir();
  t = await telaNova();
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  await entrar(t, 'conta_um');
  await t.clicar('[data-testid=mode-tab-image]');
  await af('d.selection=Selection.create(d,[]);return 1');
  confere('sem seleção, sem botão', !(await botao()));

  await af("const F=require('/fills.js').FillDescriptor,{RGBA8}=require('/colours.js');no('elipse').brushFillDescriptor=F.createSolid(RGBA8(200,30,60,255));sel('elipse');return 1");
  let c = await trazer();
  confere('a seleção chega ao campo como JPEG', c.nome === 'affinity.jpg' && c.tipo === 'image/jpeg', `${c.w} × ${c.h}, ${c.bytes} bytes, ${c.ms} ms`);
  confere('desenho pequeno ganha definição', Math.max(c.w, c.h) === 1024 && Math.abs(c.w / c.h - 400 / 600) < .01);
  confere('transparência vira branco', branco(c.canto) && c.meio[0] > 170 && c.meio[1] < 90, JSON.stringify([c.canto, c.meio]));
  await salvar(t, 'r-campo');
  await salvar(barra, 'r-barra');
  for (const c of ['affinity_selecionado', 'affinity_enviar']) confere(`site não pode chamar ${c}`, (await t.js(`__TAURI_INTERNALS__.invoke("${c}",{agora:true}).then(()=>"CHAMOU",()=>"negado")`)) === 'negado');

  await af("sel('retangulo','girada90');return 1");
  c = await trazer();
  confere('várias camadas vão juntas, sem distorcer', Math.abs(c.w / c.h - 1700 / 1700) < .35 && Math.max(c.w, c.h) >= 1024 && Math.max(c.w, c.h) <= 2048, `${c.w} × ${c.h}`);
  confere('documento e seleção ficam como estavam', (await af('return {n:[...d.selection.nodes].length,desfazer:d.history.position}')).n === 2);
  confere('o app não gerou nada', (await t.js('gerados.length')) === 0);
  confere('nenhum arquivo ficou na Área de Trabalho', !sobras().length, sobras().join());

  // A seleção sumiu entre o botão aparecer e o clique.
  await ate(botao, 'botão');
  await af('d.selection=Selection.create(d,[]);return 1');
  await barra.js('document.querySelector("#do-affinity").click()');
  await aviso(t, 'Nada está selecionado no Affinity', 8000);
  confere('seleção vazia é explicada', true);
  await ate(async () => !(await botao()), 'botão some', 9000);
  confere('sem seleção, o botão some', true);

  await fecharCena(); await criarCena('CMYKA8');
  await af("sel('curva');return 1");
  c = await trazer();
  confere('documento em CMYK também vai', c.tipo === 'image/jpeg' && branco(c.canto), `${c.w} × ${c.h}`);
  confere('sem erros nas telas', !barra.erros.length && !t.erros.length, [...barra.erros, ...t.erros].join('\n'));
  await fecharCena();
  await fechar();
} catch (e) { falhou(e.stack); if (t) await salvar(t, 'falha').catch(() => {}); await fecharCena().catch(() => {}); } finally { terminar(); }
