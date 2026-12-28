// Peças usadas pela barra e pelo painel lateral. Todo texto de fora entra por textContent, nunca como HTML.
import { estrelas } from './estrelas.js';

export const invocar = window.__TAURI_INTERNALS__.invoke;
export const CORES = ['#FF47FF', '#42C6FF', '#24C7C2', '#FFB340', '#A78BFA'];
export const textos = await (await fetch('textos.json')).json();
export const $ = (s) => document.querySelector(s);

export const idiomaEmUso = (escolhido) => {
  if (escolhido !== 'sistema') return escolhido;
  const s = navigator.language;
  return textos[s] ? s : s.startsWith('pt') ? 'pt-PT' : s.startsWith('es') ? 'es' : 'en';
};
/** Texto de uma parte da tabela (`app` ou `painel`), com `{nomes}` trocados. */
export const traduzir = (idioma, parte, chave, v = {}) => (textos[idioma][parte][chave] ?? textos['pt-BR'][parte][chave] ?? '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

/** Cria um elemento: atributos, eventos (`on...`) e filhos. */
export const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'role' && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...filhos);
  return e;
};
/** Carregamento do app: estrelas, brilho e uma frase. */
export const magia = (id) => el('div', { id, className: 'magia' }, el('div', { className: 'aura' }), estrelas(), el('p', { role: 'status' }));
export const icone = (nome) => { const i = el('i'); i.style.setProperty('--i', `url(icones/${nome}.svg)`); return i; };

let apertados = 0;
const adiados = new Set();
/** Desenho que troca os botões da tela: espera a pessoa soltar o que está segurando, senão o botão sumiria debaixo do dedo. */
export const semTirarODedo = (desenhar) => { const f = () => { if (apertados) adiados.add(f); else desenhar(); }; return f; };
const SEGURAR = 900; // ms; a mesma duração está no estilo, em `.segurar`
/**
 * Botão que só age depois de segurado, no mouse, no dedo ou no teclado. Soltar antes desiste e `avisar` diz como funciona.
 * O leitor de tela não segura: para ele, vale acionar duas vezes em seguida.
 */
export const segurar = (botao, t, avisar, acao) => {
  let relogio = null, armado = 0;
  const soltar = () => {
    if (!relogio) return;
    clearTimeout(relogio); relogio = null; botao.classList.remove('apertado');
    apertados--;
    const l = [...adiados];
    adiados.clear();
    l.forEach((f) => f());
  };
  const apertar = () => {
    if (relogio || botao.disabled) return;
    apertados++;
    botao.classList.add('apertado');
    relogio = setTimeout(() => { soltar(); acao(botao); }, SEGURAR);
  };
  const curto = () => { if (relogio) { soltar(); avisar(t('segure')); } };
  botao.classList.add('segurar');
  botao.title = t('segure');
  botao.addEventListener('pointerdown', (e) => { if (e.button === 0) apertar(); });
  botao.addEventListener('pointerup', curto);
  for (const tipo of ['pointerleave', 'pointercancel', 'blur']) botao.addEventListener(tipo, soltar);
  botao.addEventListener('contextmenu', (e) => e.preventDefault());
  const tecla = (e) => e.key === 'Enter' || e.key === ' ';
  botao.addEventListener('keydown', (e) => { if (tecla(e)) { e.preventDefault(); if (!e.repeat) apertar(); } });
  botao.addEventListener('keyup', (e) => { if (tecla(e)) { e.preventDefault(); curto(); } });
  botao.addEventListener('click', (e) => {
    if (e.detail) return; // mouse e dedo já passaram por cima
    if (Date.now() - armado < 5000) { armado = 0; acao(botao); } else { armado = Date.now(); avisar(t('deNovo')); }
  });
  return botao;
};

const escuroDoSistema = matchMedia('(prefers-color-scheme: dark)');
export const aparencia = ({ tema, fonte, idioma }) => {
  const r = document.documentElement;
  r.dataset.modo = tema === 'sistema' ? (escuroDoSistema.matches ? 'escuro' : 'claro') : tema;
  r.dataset.fonte = fonte;
  r.lang = idiomaEmUso(idioma);
};
export const aoMudarSistema = (f) => escuroDoSistema.addEventListener('change', f);
