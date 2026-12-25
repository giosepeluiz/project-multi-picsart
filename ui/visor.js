// Visor: o original em pixels reais, ou dois lado a lado com o mesmo zoom e a mesma posição.
import { $, el, invocar, magia } from './comum.js';

const PERTO = 8; // até 800%
let t, fechar;
let fotos = [];              // { nome, w, h, url, lado, img, legenda }
let zoom = 1;                // sobre o enquadramento: 1 mostra a foto inteira
let fixo = 'inteira';        // 'inteira' ou 'real' continuam valendo quando a janela muda de tamanho
let centro = [.5, .5];       // ponto da foto no meio da tela, de 0 a 1: é ele que mantém as duas juntas
let vez = 0, erro = '';

const entre = (v, a, b) => Math.min(Math.max(v, a), b);
const tela = () => devicePixelRatio || 1;
/** Escala que mostra a foto inteira. Sozinha, uma foto pequena não é esticada; em par, as duas ocupam o mesmo tamanho. */
const inteira = (f) => { const e = Math.min(f.lado.clientWidth / f.w, f.lado.clientHeight / f.h); return fotos.length > 1 ? e : Math.min(e, 1 / tela()); };
/** Zoom em que a foto com mais pixels fica em 100%. */
const real = () => { const f = fotos.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)); return 1 / (tela() * inteira(f)); };
/** Até onde o centro pode ir sem sobrar vazio de um lado só. */
const faixa = (lado, foto) => (lado >= foto ? [.5, .5] : [lado / foto / 2, 1 - lado / foto / 2]);
const tamanho = (f) => { const e = inteira(f) * zoom; return [f.w * e, f.h * e]; };
const faixas = (f) => { const [w, h] = tamanho(f); return [faixa(f.lado.clientWidth, w), faixa(f.lado.clientHeight, h)]; };

const desenhar = () => {
  const pronto = fotos.length > 0 && fotos.every((f) => f.w);
  $('#titulo-visor').textContent = t(fotos.length > 1 ? 'comparar' : 'original');
  $('#carga-visor').hidden = pronto || !!erro;
  $('#carga-visor p').textContent = t('preparandoPrevia');
  $('#erro-visor').textContent = erro ? t('erro_' + erro) || t('erro_interno') : '';
  $('#dica-visor').textContent = pronto ? t('dicaVisor') : '';
  for (const b of $('#zoom-visor').querySelectorAll('button')) b.disabled = !pronto;
  if (!pronto || !fotos[0].lado.clientWidth) return;
  const cem = real();
  if (fixo) zoom = fixo === 'real' ? cem : 1;
  zoom = entre(zoom, Math.min(1, cem), Math.max(1, cem * PERTO));
  const todas = fotos.map(faixas);
  centro = centro.map((c, i) => entre(c, Math.min(...todas.map((x) => x[i][0])), Math.max(...todas.map((x) => x[i][1]))));
  const exato = (v) => Math.round(v * tela()) / tela(); // sem meio pixel, que borraria a foto em 100%
  for (const f of fotos) {
    const [w, h] = tamanho(f), [fx, fy] = faixas(f);
    f.img.style.width = w + 'px';
    f.img.style.height = h + 'px';
    f.img.style.translate = `${exato(f.lado.clientWidth / 2 - entre(centro[0], ...fx) * w)}px ${exato(f.lado.clientHeight / 2 - entre(centro[1], ...fy) * h)}px`;
    const e = inteira(f) * zoom * tela();
    f.img.classList.toggle('pontos', e >= 2);
    f.lado.classList.toggle('mao', w > f.lado.clientWidth + 1 || h > f.lado.clientHeight + 1);
    const n = (v) => v.toLocaleString(document.documentElement.lang);
    f.legenda.lastChild.textContent = `${n(f.w)} × ${n(f.h)} px · ${Math.round(e * 100)}%`;
  }
  $('#ver-inteira').ariaPressed = String(fixo === 'inteira');
  $('#ver-real').ariaPressed = String(fixo === 'real');
};

/** Muda o zoom sem tirar do lugar o ponto que está sob o mouse. */
const aproximar = (novo, f = fotos[0], x = f.lado.clientWidth / 2, y = f.lado.clientHeight / 2, modo = '') => {
  if (!f?.w) return;
  fixo = modo;
  const longe = [x - f.lado.clientWidth / 2, y - f.lado.clientHeight / 2];
  const antes = tamanho(f), [fx, fy] = faixas(f);
  const ponto = [entre(centro[0], ...fx) + longe[0] / antes[0], entre(centro[1], ...fy) + longe[1] / antes[1]];
  zoom = entre(novo, Math.min(1, real()), Math.max(1, real() * PERTO));
  const depois = tamanho(f);
  centro = ponto.map((p, i) => p - longe[i] / depois[i]);
  desenhar();
};
const mover = (f, dx, dy) => { const [w, h] = tamanho(f), [fx, fy] = faixas(f); centro = [entre(centro[0], ...fx) - dx / w, entre(centro[1], ...fy) - dy / h]; desenhar(); };
const verInteira = (f, x, y) => aproximar(1, f, x, y, 'inteira');
const verReal = (f, x, y) => aproximar(real(), f, x, y, 'real');

const montarLado = (f) => {
  f.img = el('img', { alt: '', draggable: false });
  f.lado = el('div', { className: 'lado', role: 'img', ariaLabel: f.nome, tabIndex: 0 }, f.img);
  f.legenda = el('figcaption', {}, el('b', {}, f.nome), el('span'));
  const onde = (e) => { const r = f.lado.getBoundingClientRect(); return [e.clientX - r.x, e.clientY - r.y]; };
  f.lado.addEventListener('wheel', (e) => { e.preventDefault(); aproximar(zoom * Math.exp(-e.deltaY / 500), f, ...onde(e)); }, { passive: false });
  f.lado.addEventListener('dblclick', (e) => (fixo === 'inteira' ? verReal : verInteira)(f, ...onde(e)));
  f.lado.addEventListener('pointerdown', (e) => { if (e.button > 1 || !f.w) return; e.preventDefault(); f.lado.focus({ focusVisible: false }); f.lado.setPointerCapture(e.pointerId); f.lado.classList.add('arrastando'); });
  f.lado.addEventListener('pointermove', (e) => { if (f.lado.hasPointerCapture(e.pointerId)) mover(f, e.movementX, e.movementY); });
  for (const tipo of ['pointerup', 'pointercancel']) f.lado.addEventListener(tipo, () => f.lado.classList.remove('arrastando'));
  return el('figure', {}, f.lado, f.legenda);
};

export const abrirVisor = async () => {
  esquecerVisor();
  const esta = vez;
  desenhar();
  try {
    const novas = await invocar('visor_dados');
    if (esta !== vez) return;
    fotos = novas.map(({ nome }) => ({ nome, w: 0, h: 0 }));
    $('#lados').replaceChildren(...fotos.map(montarLado));
    desenhar();
    fotos[0]?.lado.focus({ focusVisible: false });
    await Promise.all(fotos.map(async (f, n) => {
      const bytes = await invocar('visor_imagem', { n });
      if (esta !== vez) return; // fechou enquanto carregava
      f.img.src = f.url = URL.createObjectURL(new Blob([bytes]));
      await f.img.decode();
      if (esta === vez) [f.w, f.h] = [f.img.naturalWidth, f.img.naturalHeight];
    }));
    // Uma foto só abre em 100%. Para comparar, primeiro as duas inteiras.
    if (esta === vez && fotos.length === 1) fixo = 'real';
  } catch (e) { if (esta === vez) erro = typeof e === 'string' ? e : 'interno'; }
  if (esta === vez) desenhar();
};
/** Solta as imagens: duas de 8K ocupam bastante memória. */
export const esquecerVisor = () => {
  vez++;
  for (const f of fotos) if (f.url) URL.revokeObjectURL(f.url);
  fotos = []; zoom = 1; fixo = 'inteira'; centro = [.5, .5]; erro = '';
  $('#lados').replaceChildren();
};
export const redesenharVisor = desenhar;

export const prepararVisor = (traduzir, aoFechar) => {
  t = traduzir; fechar = aoFechar;
  $('#lados').after(magia('carga-visor'));
  $('#menos-visor').onclick = () => aproximar(zoom / 1.25);
  $('#mais-visor').onclick = () => aproximar(zoom * 1.25);
  $('#ver-inteira').onclick = () => verInteira();
  $('#ver-real').onclick = () => verReal();
  $('#fechar-visor').onclick = fechar;
  new ResizeObserver(() => { if (!$('#visor').hidden) desenhar(); }).observe($('#lados'));
  $('#visor').addEventListener('keydown', (e) => {
    if (!fotos[0]?.w || e.altKey || e.ctrlKey) return;
    const f = fotos.find((x) => x.lado === document.activeElement) || fotos[0], passo = 80;
    const acao = {
      '+': () => aproximar(zoom * 1.25), '=': () => aproximar(zoom * 1.25), '-': () => aproximar(zoom / 1.25), 0: () => verInteira(), 1: () => verReal(),
      ArrowLeft: () => mover(f, passo, 0), ArrowRight: () => mover(f, -passo, 0), ArrowUp: () => mover(f, 0, passo), ArrowDown: () => mover(f, 0, -passo),
    }[e.key];
    if (acao) { e.preventDefault(); acao(); }
  });
};
