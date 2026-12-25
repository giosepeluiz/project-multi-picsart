// O carregamento aparece enquanto a página, os botões da foto ou o original não chegam. Uso: node carregar.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
process.env.MP_ATRASO = '2500';
const { ate, dormir } = await import('./cdp.mjs');
const p = await import('./preparar.mjs');
const { abrir, confere, entrar, falhou, fechar, salvar, telaNova, terminar } = p;

let t;
const T = (id) => `[data-testid=${id}]`;
/** Camada de carregamento na página: '' é a de tela cheia e 'pequena' é a do painel da foto. */
const camada = (classe) => t.js(`!!document.querySelector('[data-mp-carregando="${classe}"]')`);
/** Enquanto o app espera a página: a barra ocupa a janela e mostra as estrelas. */
const aberta = () => p.barra.js("innerHeight>200&&getComputedStyle(document.querySelector('#abrindo')).display!=='none'&&!!document.querySelector('#abrindo svg')&&document.querySelector('#abrindo p').textContent.length>3");
try {
  await abrir();
  confere('antes de a página chegar, a janela mostra as estrelas', await ate(aberta, 'carregamento da janela', 5000));
  await salvar(p.barra, 'c-janela');
  confere('sem frestas: ocupa a janela toda abaixo da barra', await p.barra.js("(()=>{const r=document.querySelector('#abrindo').getBoundingClientRect();return r.left===0&&Math.round(r.right)===innerWidth&&Math.round(r.bottom)===innerHeight&&r.top<=61})()"));
  t = await telaNova(async (x) => { t = x; confere('a página continua com o mesmo carregamento', await camada('')); await salvar(x, 'c-pagina'); });
  confere('a barra volta ao tamanho dela', await ate(() => p.barra.js('innerHeight<=80'), 'barra pequena'));
  confere('página livre depois de pronta', !(await camada('')) && await t.js("document.elementFromPoint(innerWidth/2,innerHeight/2)?.dataset.mpCarregando===undefined"));
  await entrar(t, 'conta_um');

  // Painel da foto: o site monta os botões depois.
  await t.js('atrasoFoto=1800');
  await t.clicar('#g-pequena');
  confere('foto sem botões mostra o carregamento', await ate(() => camada('pequena'), 'carregamento da foto', 1500));
  await dormir(300);
  await salvar(t, 'c-foto');
  await ate(() => t.js(`!!document.querySelector('${T('generation-download')}')`), 'botões do site');
  await ate(async () => !(await camada('pequena')), 'carregamento sair', 3000);
  confere('some quando os botões chegam', true);
  // O original ainda está vindo: as estrelas ficam no ícone do Copiar, e o botão continua clicável.
  const ocupado = async () => { const { root } = await t.manda('DOM.getDocument', { depth: -1, pierce: true }); let v = null; const anda = (x) => { const i = x.attributes?.indexOf('aria-busy') ?? -1; if (x.nodeName === 'BUTTON' && i >= 0) v = x.attributes[i + 1]; [...(x.shadowRoots || []), ...(x.children || [])].forEach(anda); }; anda(root); return v; };
  confere('Copiar mostra que o original está chegando', await ate(async () => (await ocupado()) === 'true', 'copiar ocupado', 2000));
  await salvar(t, 'c-copiar');
  confere('e volta ao normal', await ate(async () => (await ocupado()) === 'false', 'copiar pronto', 8000));

  // Arquivo que nunca ganha botões: não fica preso.
  await t.js("document.querySelector('#fundo').remove();atrasoFoto=20000");
  await t.clicar('#g-alfa');
  await ate(() => camada('pequena'), 'carregamento da foto', 1500);
  confere('sem botões, sai sozinho', await ate(async () => !(await camada('pequena')), 'sair sozinho', 5500));
  await t.js("document.querySelector('#fundo').remove()");

  // Recarregar: aparece na página antiga e continua na nova.
  // Na hora da troca, a página antiga anota se as estrelas estavam na frente.
  await t.js("window.antiga=1;addEventListener('pagehide',()=>{sessionStorage.estrelas=!!document.querySelector('[data-mp-carregando=\"\"]')});setTimeout(()=>location.reload(),50)");
  await ate(() => t.js("window.antiga===undefined&&!!document.querySelector('#g-grande')"), 'página nova', 20000);
  confere('recarregar mostra o carregamento já na página antiga', (await t.js('sessionStorage.estrelas')) === 'true');
  confere('e sai quando a página nova está pronta', await ate(async () => !(await camada('')), 'sair', 12000));
  confere('sem erros nas telas', !p.barra.erros.length && !t.erros.length, [...p.barra.erros, ...t.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); if (t) await salvar(t, 'falha').catch(() => {}); } finally { terminar(); }
