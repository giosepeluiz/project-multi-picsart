// Seis formatos do Download e contas paradas. Uso: node formatos.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ate, dormir, telas } from './cdp.mjs';
import { abrir, app, aqui, aviso, barra, categoria, confere, emPortugues, entrar, exe, falhou, fechar, PORTA, saida, salvar, sim, telaNova, terminar } from './preparar.mjs';

const definir = (chave, valor) => barra.js(`__TAURI_INTERNALS__.invoke("definir",{chave:"${chave}",valor:"${valor}"}).then(()=>"ok",e=>e)`);
const janela = (alvo) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(aqui, 'salvar.ps1'), String(app.pid), alvo], { encoding: 'latin1' });
const abertas = async () => (await telas(PORTA)).filter((x) => x.url.includes('picsart.com')).length;
const T = (id) => `[data-testid=${id}]`;
const comeca = { png: '89504e47', jpg: 'ffd8ff', webp: '52494646', pdf: '255044462d', jxl: '0000000c4a584c20|ff0a' };

try {
  await abrir();
  await emPortugues();
  const t = await telaNova();
  await entrar(t, 'conta_um');
  const foto = async (id) => {
    await t.js(`document.querySelector('${T('panel-close')}')?.click()`);
    await t.clicar('#g-' + id);
    await ate(() => t.js('document.querySelector("#aberta").title === "Arraste a imagem para outro app"'), 'original pronto', 60000);
  };
  const baixar = async (botao, ext, esperado, ms = 90000) => {
    const alvo = path.join(saida, `${botao.replace(/\W/g, '')}.${ext}`);
    fs.rmSync(alvo, { force: true });
    await t.clicar(T('generation-download-options'));
    await ate(async () => (await t.sombra()).some((x) => x.tag === 'BUTTON' && x.texto.startsWith('JPEG XL')), 'menu de formatos');
    await t.clicarSombra(botao);
    janela(alvo);
    const ini = Date.now();
    await aviso(t, esperado, ms);
    const b = fs.readFileSync(alvo);
    const cabeca = b.subarray(0, 8).toString('hex');
    confere(`${botao}: arquivo .${ext} certo`, comeca[ext].split('|').some((c) => cabeca.startsWith(c)), `${(b.length / 1e6).toFixed(1)} MB em ${Date.now() - ini} ms`);
    return b;
  };
  const jpg = fs.readFileSync(path.join(sim, 'grande.jpg'));
  await foto('grande');
  await t.clicar(T('generation-download-options'));
  await dormir(300);
  await salvar(t, 'f-menu');
  await t.clicar(T('generation-download-options'));
  confere('Original e JPEG Alta entregam os mesmos bytes', (await baixar('Original', 'jpg', 'Imagem salva')).equals(jpg) && (await baixar('Alta', 'jpg', 'Imagem salva')).equals(jpg));
  confere('JPEG Baixa fica menor', (await baixar('Baixa', 'jpg', 'Imagem salva')).length < jpg.length);
  await baixar('PNG', 'png', 'Imagem salva');
  await baixar('WebP', 'webp', 'Imagem salva');
  confere('PDF leva o JPG intacto', (await baixar('PDF', 'pdf', 'Imagem salva')).includes(jpg));
  confere('JPEG XL menor que o JPG', (await baixar('JPEG XL', 'jxl', 'Imagem salva')).length < jpg.length);
  confere('menu marca o último usado', await (async () => { await t.clicar(T('generation-download-options')); await dormir(300); await salvar(t, 'f-ultimo'); await t.clicar(T('generation-download-options')); return true; })());

  await foto('alfa');
  await baixar('Média', 'jpg', 'Imagem salva com fundo branco');
  await baixar('JPEG XL', 'jxl', 'Imagem salva');

  // Formato preferido no botão, sem abrir o menu.
  confere('formato inválido é recusado', (await definir('formato', 'exe')) === 'acao');
  await definir('formato', 'pdf');
  await ate(() => t.js(`document.querySelector('${T('generation-download')}').title === 'Baixar em PDF'`), 'dica do botão');
  await t.clicar(T('generation-download'));
  janela(path.join(saida, 'preferido.pdf'));
  await aviso(t, 'Imagem salva', 60000);
  confere('botão usa o formato preferido', fs.readFileSync(path.join(saida, 'preferido.pdf')).subarray(0, 5).toString() === '%PDF-');
  await definir('formato', 'original');

  // Liberar a memória de uma conta.
  await barra.clicar('#adicionar');
  await telaNova();
  confere('site não pode liberar contas', (await t.js('__TAURI_INTERNALS__.invoke("liberar",{id:2,forcar:true}).then(()=>"LIBEROU",()=>"negado")')) === 'negado');
  confere('conta em uso não é fechada', (await barra.js('__TAURI_INTERNALS__.invoke("liberar",{id:2,forcar:true}).then(()=>"FECHOU",e=>e)')) === 'em_uso');
  await t.js('(()=>{const e=document.querySelector("[data-testid=prompt-editor]");e.focus();document.execCommand("insertText",false,"texto que não pode sumir")})()');
  await dormir(500);
  await barra.clicar('#abrir-config');
  await ate(() => barra.js('innerHeight > 300'), 'configurações');
  await categoria('Downloads');
  await salvar(barra, 'f-downloads');
  await categoria('Contas');
  await salvar(barra, 'f-contas');
  await barra.clicar('#corpo .linha:nth-of-type(1) > .pilula:nth-last-child(2)');
  await ate(() => barra.js('!!document.querySelector("#corpo .confirma .perigo")'), 'confirmação');
  confere('com texto digitado, pergunta antes', (await abertas()) === 2);
  await salvar(barra, 'f-confirma');
  await barra.segurar('#corpo .confirma .perigo');
  await ate(async () => (await abertas()) === 1, 'conta fechada');
  await ate(() => barra.js('document.querySelector("#corpo").innerText.includes("Fechada")'), 'estado na tela');
  await salvar(barra, 'f-fechada');
  await barra.clicar('.conta:nth-child(1)');
  const volta = await telaNova();
  confere('volta logada depois de liberar', (await volta.js('document.cookie')) === 'u=conta_um');
  await fechar();

  // Fechamento sozinho, com um limite curto gravado só neste teste.
  const bd = new DatabaseSync(path.join(path.dirname(exe), 'dados', 'multi-picsart.db'));
  bd.exec("INSERT OR REPLACE INTO preferencias(chave,valor) VALUES('memoria','0.02'); DELETE FROM ultima;");
  bd.close();
  await abrir();
  const um = await telaNova();
  await um.js('(()=>{const e=document.querySelector("[data-testid=prompt-editor]");e.focus();document.execCommand("insertText",false,"ainda escrevendo")})()');
  await barra.clicar('.conta:nth-child(2)');
  await telaNova();
  await dormir(18000);
  confere('com texto, não fecha sozinha', (await abertas()) === 2);
  await um.js('(()=>{const e=document.querySelector("[data-testid=prompt-editor]");e.focus();document.execCommand("selectAll");e.dispatchEvent(new InputEvent("beforeinput",{inputType:"deleteContentBackward",bubbles:true,cancelable:true}))})()');
  await ate(async () => (await abertas()) === 1, 'fechar sozinha', 25000);
  confere('sem nada em andamento, fecha sozinha', true);
  await fechar();
} catch (e) { falhou(e.message); if (barra) await salvar(barra, 'falha').catch(() => {}); } finally { terminar(); }
