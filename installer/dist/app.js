'use strict';
const { invoke } = window.__TAURI__.core, { listen } = window.__TAURI__.event;
const $ = (s) => document.querySelector(s);
const sis = navigator.language.toLowerCase();
let idioma = sis.startsWith('pt-br') ? 1 : sis.startsWith('pt') ? 0 : sis.startsWith('es') ? 3 : 2;
let info, ecra = 'boas', erro = '', aberta = false;
const op = { aceite: false, destino: '', menu: true, ambiente: false, dados: false, fechar: true };
let dica = Math.floor(Math.random() * DICAS.length);
/** Uma ilustração por etapa. Durante a instalação, ela e a dica trocam a cada 8 segundos. */
const ARTES = ['contas', 'prompts', 'original', 'affinity', 'magia'];
const ETAPA = { boas: 0, licenca: 1, destino: 2, fechar: 2, fazer: 4, fim: 0, erro: 1 };
let arte = 0;
function mostrarArte(n) {
  if (n === arte) return;
  arte = n; $('#arte').classList.add('sai');
  setTimeout(() => { $('#arte').src = `arte-${ARTES[arte]}.svg`; $('#arte').classList.remove('sai'); }, 350);
}
setInterval(() => {
  if (ecra !== 'fazer' || info.desinstalar) return;
  dica = (dica + 1) % DICAS.length; mostrarArte((arte + 1) % ARTES.length);
  $('#info p').textContent = `${t('dica')}: ${DICAS[dica][idioma]}`;
}, 8000);
const t = (k, v = {}) => TEXTOS[k][idioma].replace(/\{(\w+)\}/g, (_, x) => (x === 'app' ? IDENTIDADE.nome : v[x]));

/** Cria um elemento; texto entra sempre como texto, nunca como HTML. */
function el(tag, props = {}, ...filhos) { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; }
const visto = (campo, k, mudou) => el('label', {}, el('input', { type: 'checkbox', checked: op[campo], onchange: (e) => { op[campo] = e.target.checked; mudou && mudou(); } }), t(k));
const botao = (k, fn, p, desligado) => el('button', { type: 'button', textContent: t(k), className: p ? 'p' : '', disabled: !!desligado, onclick: fn });
/** Opção de apagar os dados: diz logo o que se perde, e o botão principal também muda. */
const rotulo = () => t(info.desinstalar ? (op.dados ? 'desinstalarApagar' : 'desinstalar') : op.dados ? 'instalarApagar' : 'instalar');
const apagar = () => !info.dados ? [el('label', { className: 'nada' }, el('input', { type: 'checkbox', disabled: true }), t(info.desinstalar ? 'apagar' : 'apagarAtuais')), el('p', { className: 'nota sob', textContent: t('semDados') })] : [visto('dados', info.desinstalar ? 'apagar' : 'apagarAtuais', () => { $('#perda').hidden = !op.dados; $('#botoes .p').textContent = rotulo(); }),
  el('p', { id: 'perda', className: 'erro', hidden: !op.dados, textContent: t('perda') })];
/** A opção de fechar só aparece com o programa aberto, e acompanha-o enquanto o ecrã está à vista. */
const lugarAberta = () => el('div', { id: 'aberta', hidden: true }, visto('fechar', 'fecharApp'), el('p', { className: 'nota', textContent: t('fecharNota') }));
async function verAberta() {
  const sitio = $('#aberta'); if (!sitio) return;
  aberta = await invoke('aberta', { destino: op.destino }).catch(() => false);
  sitio.hidden = !aberta;
}
setInterval(verAberta, 1000);
const ir = (e) => { ecra = e; desenhar(); };
const sair = (abrir = false) => invoke('terminar', { abrir });

let desistiu = false;
async function executar() {
  try {
    if (op.fechar && await invoke('aberta', { destino: op.destino })) { ir('fechar'); await invoke('fechar_app', { destino: op.destino }); }
    ir('fazer');
    if (info.desinstalar) await invoke('desinstalar', { apagarDados: op.dados });
    else await invoke('instalar', { pedido: { destino: op.destino, menu: op.menu, ambiente: op.ambiente, apagarDados: op.dados } });
    ir('fim');
  } catch (e) { erro = String(e); if (desistiu) { desistiu = false; ir(info.desinstalar ? 'boas' : 'destino'); } else ir('erro'); }
}

const ECRAS = {
  boas: () => info.desinstalar
    ? [[el('h1', { textContent: t('remover') }), el('p', { textContent: t('removerTexto') }), el('p', { className: 'nota', textContent: info.destino }), ...apagar(), lugarAberta()],
       [botao('cancelar', () => sair()), Object.assign(botao('desinstalar', executar, true), { textContent: rotulo() })]]
    : [[el('img', { className: 'logo', src: 'icon.svg', alt: '' }), el('h1', { textContent: t(info.anterior ? 'atualizar' : 'boas') }), el('p', { className: 'nota', textContent: t('versao', { v: info.versao }) }), el('p', { textContent: t('oque') }),
        ...(info.anterior ? [el('p', { textContent: t('anterior', { v: info.anterior }) })] : []),
        el('label', { className: 'base' }, t('idioma'), (() => { const s = el('select', { onchange: (e) => { idioma = +e.target.value; desenhar(); } }); IDIOMAS.forEach((i, n) => s.append(el('option', { value: n, textContent: i[1], selected: n === idioma }))); return s; })())],
       [botao('cancelar', () => sair()), botao('avancar', () => ir('licenca'), true)]],
  licenca: () => [[el('h1', { textContent: t('licenca') }), el('pre', { tabIndex: 0, textContent: info.licenca }), visto('aceite', 'aceito', () => { $('#botoes .p').disabled = !op.aceite; })],
    [botao('cancelar', () => sair()), botao('voltar', () => ir('boas')), botao('avancar', () => ir('destino'), true, !op.aceite)]],
  destino: () => [[el('h1', { textContent: t('onde') }), el('label', { htmlFor: 'pasta', textContent: t('pasta') }),
      el('div', { className: 'linha' }, el('input', { id: 'pasta', type: 'text', value: op.destino, spellcheck: false, oninput: (e) => (op.destino = e.target.value) }),
        botao('escolher', async () => { const p = await invoke('escolher_pasta', { atual: op.destino }); if (p) { op.destino = p; desenhar(); } })),
      visto('menu', 'menu'), visto('ambiente', 'ambiente'), ...apagar(), lugarAberta()],
    [botao('cancelar', () => sair()), botao('voltar', () => ir('licenca')), Object.assign(botao('instalar', executar, true), { textContent: rotulo() })]],
  fechar: () => [[el('h1', { textContent: t('fechando') }), el('p', { textContent: t('fechandoTexto') })], [botao('cancelar', () => { desistiu = true; invoke('desistir'); })]],
  fazer: () => [[], []],
  fim: () => info.desinstalar ? [[el('h1', { textContent: t('removido') })], [botao('fechar', () => sair(), true)]]
    : [[el('img', { className: 'logo', src: 'icon.svg', alt: '' }), el('h1', { textContent: t('pronto') }), el('p', { textContent: t('prontoTexto') }), el('p', { className: 'nota', textContent: t('fixar') })], [botao('fechar', () => sair()), botao('abrir', () => sair(true), true)]],
  erro: () => [[el('h1', { textContent: t('falhou') }), el('p', { className: 'erro', textContent: t(TEXTOS[erro.split(':')[0]] ? erro.split(':')[0] : 'geral') })],
    [botao('copiar', () => navigator.clipboard.writeText(`${IDENTIDADE.nome} ${info.versao}: ${erro}`)), ...(info.desinstalar ? [] : [botao('voltar', () => ir('destino'))]), botao('fechar', () => sair()), botao(erro === 'APP_ABERTA' ? 'fecharTentar' : 'tentar', () => { if (erro === 'APP_ABERTA') op.fechar = true; executar(); }, true)]]
};

function desenhar() {
  document.title = IDENTIDADE.nome;
  document.documentElement.lang = IDIOMAS[idioma][0];
  const [corpo, botoes] = ECRAS[ecra]();
  $('#cartao').replaceChildren(...corpo);
  $('#botoes').replaceChildren(...botoes);
  $('#credito').textContent = t('credito');
  $('#info').replaceChildren();
  if (ecra === 'fazer') $('#info').append(...(info.desinstalar ? [el('p', { textContent: t('removendo') }), el('progress')] : [el('p', { textContent: `${t('dica')}: ${DICAS[dica][idioma]}` }), el('progress', { max: 100, value: 0 }), el('p', { id: 'pct', className: 'nota', textContent: t('instalando', { p: 0 }) })]));
  mostrarArte(ETAPA[ecra]);
  verAberta();
  const foco = $('#botoes .p:not(:disabled)'); if (foco) foco.focus();
}
listen('progresso', ({ payload: p }) => { const b = $('progress'), n = $('#pct'); if (b && n) { b.value = p; n.textContent = t('instalando', { p }); } });
invoke('info').then((i) => { info = i; op.destino = i.destino; desenhar(); });
