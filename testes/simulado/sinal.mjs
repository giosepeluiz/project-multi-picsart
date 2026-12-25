// Sinal na aba da conta: gerando e geração terminada, com a conta fora da tela.
// Uso: node sinal.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir } from './cdp.mjs';
import { abrir, barra, confere, entrar, falhou, fechar, salvar, telaNova, terminar } from './preparar.mjs';

const aba = (n) => barra.js(`(()=>{const b=document.querySelectorAll('.conta')[${n - 1}];return{classe:b.className.trim(),nome:b.ariaLabel}})()`);
// A lista de pendentes é do site: aqui o teste faz o papel dele.
const pendentes = (t, ...ids) => t.js(`localStorage.setItem('ai-playground-pending',JSON.stringify(${JSON.stringify(ids)}.map(([taskId,idade])=>({taskId,asset:{id:taskId,timestamp:Date.now()-(idade||0)}}))))`);
const espera = (n, classe) => ate(async () => (await aba(n)).classe === classe, `aba ${n}: ${classe}`, 8000);

try {
  await abrir();
  const t1 = await telaNova();
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  await entrar(t1, 'conta_um');
  await ate(() => barra.js('document.querySelector("#contas").innerText.includes("@conta_um")'), 'nome');
  await pendentes(t1, ['a'], ['b']);
  await dormir(2600);
  confere('conta na tela não recebe sinal', (await aba(1)).classe === 'conta', (await aba(1)).classe);
  await barra.clicar('#adicionar');
  const t2 = await telaNova();
  await espera(1, 'conta andando');
  confere('conta fora da tela mostra que está gerando', /^@conta_um: gerando\. Créditos: /.test((await aba(1)).nome), (await aba(1)).nome);
  await salvar(barra, 's-gerando');
  confere('conta gerando não é fechada para poupar memória', (await barra.js('__TAURI_INTERNALS__.invoke("liberar",{id:1,forcar:false})')) === false);

  // Uma de duas terminou: já avisa. O sinal fica até a pessoa voltar.
  await pendentes(t1, ['b']);
  await espera(1, 'conta pronta');
  confere('uma terminou: avisa', /^@conta_um: geração terminada\. Créditos: /.test((await aba(1)).nome), (await aba(1)).nome);
  await salvar(barra, 's-pronta');
  await t1.js('localStorage.removeItem("ai-playground-pending")');
  await dormir(2600);
  confere('o sinal espera a pessoa', (await aba(1)).classe === 'conta pronta');
  await barra.clicar('.conta:nth-child(1)');
  await espera(1, 'conta');
  confere('voltar à conta apaga o sinal', true);
  await barra.clicar('.conta:nth-child(2)');
  await dormir(2600);
  confere('sair de novo não acende o sinal antigo', (await aba(1)).classe === 'conta', (await aba(1)).classe);

  // Pendência velha, que o próprio site abandona: não é novidade.
  await pendentes(t1, ['velha', 3700000]);
  await dormir(2600);
  await t1.js('localStorage.removeItem("ai-playground-pending")');
  await dormir(2600);
  confere('pendência com mais de uma hora não conta', (await aba(1)).classe === 'conta', (await aba(1)).classe);
  confere('o app não escreveu na lista do site', (await t1.js('localStorage.getItem("ai-playground-pending")')) === null);
  await t2.js('localStorage.setItem("ai-playground-pending","{quebrado")');
  await dormir(2600);
  confere('lista estragada não derruba a página', !t2.erros.length && !t1.erros.length && !barra.erros.length, [...t1.erros, ...t2.erros, ...barra.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); if (barra) await salvar(barra, 'falha').catch(() => {}); } finally { terminar(); }
