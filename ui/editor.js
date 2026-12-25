// Editor da imagem na janela Aplicar no Affinity: mover, redimensionar, girar, espelhar, recortar, zoom e desfazer.
// Só guarda números. Os pixels do original não mudam: quem recorta e posiciona é o próprio Affinity.
import { encaixar, posicionar } from './encaixe.js';

const RAD = Math.PI / 180;
const CANTOS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const LADOS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const CURSORES = ['ew', 'nwse', 'ns', 'nesw'];
const FOLGA = 88; // espaço em volta do desenho, em pixels da tela, para as alças

const svg = (nome, atributos = {}, ...filhos) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  e.append(...filhos);
  return e;
};
const por = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
const rodar = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const entre = (v, a, b) => Math.min(Math.max(v, a), b);
/** De -180 (fora) a 180 (dentro). */
const normal = (g) => { const v = ((g + 180) % 360 + 360) % 360 - 180; return v === -180 ? 180 : v; };
const nova = () => ({ livre: null, corte: [0, 0, 1, 1], giro: 0, espelho: [false, false] });

/**
 * @param {SVGSVGElement} tela
 * @param {() => void} aoMudar chamada depois de cada mudança já desenhada
 */
export const criarEditor = (tela, aoMudar) => {
  let forma = null, ultima = null, foto = '', travado = false;
  let modo = 'preencher', ed = nova();
  let passado = [], futuro = [];
  let recorte = null;  // { r: {x,y,w,h} em pixels da imagem, prop }
  let nos = null, gesto = null, espaco = false;
  let base = 1, vista = { z: 1, x: 0, y: 0 };

  // ---------- Contas ----------
  const caixa = () => ({ x: -forma.largura / 2, y: -forma.altura / 2, w: forma.largura, h: forma.altura });
  const tamanho = () => ({ w: forma.imagem.w * ed.corte[2], h: forma.imagem.h * ed.corte[3] });
  const lugar = () => (ed.livre ? posicionar(ed.livre, caixa(), tamanho(), ed.giro * RAD) : encaixar(modo, caixa(), tamanho(), ed.giro * RAD));
  const escala = () => base / vista.z; // unidades do documento por pixel da tela
  const envoltorio = (e) => { const c = Math.abs(Math.cos(e.giro)), s = Math.abs(Math.sin(e.giro)); return [e.w * c + e.h * s, e.w * s + e.h * c]; };
  const pode = () => !!forma && !travado;

  // ---------- Desfazer ----------
  const retrato = () => JSON.stringify({ modo, ed });
  const repor = (s) => { ({ modo, ed } = JSON.parse(s)); };
  const marcar = (antes = retrato()) => { passado.push(antes); if (passado.length > 100) passado.shift(); futuro = []; };
  const mudar = (f) => { if (!pode() || recorte) return; const antes = retrato(); f(); if (retrato() !== antes) marcar(antes); atualizar(); };

  // ---------- Desenho ----------
  // Tudo sem giro em grupos, e os grupos giram: assim cada arraste é uma conta simples.
  const alca = (classe, acao, i) => svg('circle', { class: classe, 'data-acao': acao, 'data-i': i });
  // A área de pegar é maior que a bolinha, para acertar fácil.
  const alcas = (acao, n) => Array.from({ length: n }, (_, i) => [alca('alca', acao, i), alca('pega', acao, i)]);
  const cursor = (par, graus) => par.forEach((a) => { a.style.cursor = CURSORES[((Math.round(graus / 45) % 4) + 4) % 4] + '-resize'; });
  const desenhoForma = (classe) => (forma.contorno
    ? svg('path', { d: forma.contorno, 'clip-rule': 'evenodd', 'fill-rule': 'evenodd', class: classe })
    // Sem contorno (forma complexa demais), vale a caixa dela.
    : svg('rect', { ...(({ x, y, w, h }) => ({ x, y, width: w, height: h }))(caixa()), transform: `rotate(${forma.angulo / RAD})`, class: classe }));

  const montar = () => {
    if (recorte) {
      const { w: W, h: H } = forma.imagem;
      const sombra = svg('path', { class: 'sombra', 'fill-rule': 'evenodd' }), borda = svg('rect', { class: 'quadro' }), tercos = svg('path', { class: 'tercos' });
      const pegas = alcas('corte', 8);
      [...CANTOS, ...LADOS].forEach(([i, j], k) => cursor(pegas[k], Math.atan2(j, i) / RAD));
      tela.replaceChildren(...(foto ? [svg('image', { href: foto, x: -W / 2, y: -H / 2, width: W, height: H, preserveAspectRatio: 'none' })] : []), sombra, tercos, borda, ...pegas.flat());
      nos = { chave: chave(), sombra, borda, tercos, pegas };
      return;
    }
    const imagem = (classe) => {
      const dentro = svg('svg', { preserveAspectRatio: 'none' }, svg('image', { href: foto, width: forma.imagem.w, height: forma.imagem.h, preserveAspectRatio: 'none' }));
      return { g: svg('g', { class: classe }, dentro), dentro };
    };
    const imagens = foto ? [imagem('fora'), imagem('')] : [];
    const borda = svg('rect', { class: 'borda' }), haste = svg('line', { class: 'haste' }), pegas = alcas('canto', 4), giro = alcas('girar', 1)[0];
    const guia = svg('g', {}, borda, haste, ...giro, ...pegas.flat());
    tela.replaceChildren(svg('clipPath', { id: 'recorte' }, desenhoForma('')), ...imagens.slice(0, 1).map((i) => i.g), desenhoForma('corpo'),
      ...(foto ? [svg('g', { 'clip-path': 'url(#recorte)' }, imagens[1].g)] : []), desenhoForma('contorno'), guia);
    nos = { chave: chave(), imagens, borda, haste, pegas, giro, guia };
  };
  const chave = () => [forma, foto, !!recorte];

  /** Quadro que mostra tudo com folga. Fica parado durante um arraste, e também quando a pessoa escolheu o zoom. */
  const enquadrar = (e) => {
    const t = tela.getBoundingClientRect();
    if (!gesto && vista.z === 1 && !vista.x && !vista.y) {
      let x, y;
      if (recorte) [x, y] = [forma.imagem.w / 2, forma.imagem.h / 2];
      else {
        x = y = 0;
        const f = { cx: 0, cy: 0, w: forma.largura, h: forma.altura, giro: 0 };
        for (const r of [f, e]) for (const [i, j] of CANTOS) {
          const [a, b] = rodar([i * r.w / 2, j * r.h / 2], r.giro), [p, q] = rodar([r.cx + a, r.cy + b], forma.angulo);
          x = Math.max(x, Math.abs(p)); y = Math.max(y, Math.abs(q));
        }
        // Uma imagem muito maior que a forma não pode deixar a forma minúscula.
        const teto = 2 * Math.hypot(f.w, f.h);
        x = Math.min(x, teto); y = Math.min(y, teto);
      }
      base = Math.max(2 * x / Math.max(40, t.width - FOLGA), 2 * y / Math.max(40, t.height - FOLGA));
    }
    const w = (t.width || 1) * escala(), h = (t.height || 1) * escala();
    tela.setAttribute('viewBox', `${vista.x - w / 2} ${vista.y - h / 2} ${w} ${h}`);
  };

  const desenhar = () => {
    if (!forma) { tela.replaceChildren(); nos = gesto = null; return; }
    if (!nos || chave().some((v, i) => v !== nos.chave[i])) montar();
    const u = () => escala();
    const porPegas = (pegas, pontos) => pegas.forEach((par, i) => par.forEach((a, k) => por(a, { cx: pontos[i][0], cy: pontos[i][1], r: (k ? 15 : 6) * u() })));
    if (recorte) {
      enquadrar();
      const { w: W, h: H } = forma.imagem, r = recorte.r, x = r.x - W / 2, y = r.y - H / 2;
      por(nos.borda, { x, y, width: r.w, height: r.h });
      por(nos.sombra, { d: `M${-W / 2} ${-H / 2}h${W}v${H}h${-W}zM${x} ${y}h${r.w}v${r.h}h${-r.w}z` });
      por(nos.tercos, { d: [1, 2].map((k) => `M${x + r.w * k / 3} ${y}v${r.h}M${x} ${y + r.h * k / 3}h${r.w}`).join('') });
      porPegas(nos.pegas, [...CANTOS, ...LADOS].map(([i, j]) => [x + (i + 1) * r.w / 2, y + (j + 1) * r.h / 2]));
      return;
    }
    const e = lugar();
    enquadrar(e);
    const onde = `rotate(${forma.angulo / RAD}) translate(${e.cx} ${e.cy}) rotate(${ed.giro})`;
    const { w: W, h: H } = forma.imagem, [x, y, w, h] = ed.corte;
    for (const { g, dentro } of nos.imagens) {
      por(g, { transform: `${onde} scale(${ed.espelho[0] ? -1 : 1} ${ed.espelho[1] ? -1 : 1})` });
      por(dentro, { x: -e.w / 2, y: -e.h / 2, width: e.w, height: e.h, viewBox: `${x * W} ${y * H} ${w * W} ${h * H}` });
    }
    por(nos.guia, { transform: onde });
    por(nos.borda, { x: -e.w / 2, y: -e.h / 2, width: e.w, height: e.h });
    por(nos.haste, { x1: 0, y1: -e.h / 2, x2: 0, y2: -e.h / 2 - 28 * u() });
    porPegas(nos.pegas, CANTOS.map(([i, j]) => [i * e.w / 2, j * e.h / 2]));
    porPegas([nos.giro], [[0, -e.h / 2 - 28 * u()]]);
    CANTOS.forEach(([i, j], k) => cursor(nos.pegas[k], forma.angulo / RAD + ed.giro + (i === j ? 45 : 135)));
  };
  const atualizar = () => { desenhar(); aoMudar(); };

  // ---------- Posição ----------
  /** Guarda a posição, sem deixar a imagem sair toda da forma nem sumir. */
  const mover = (r) => {
    const c = caixa(), minimo = Math.min(c.w, c.h) * .1;
    if (!(r.w >= minimo / 2 && r.h >= minimo / 2 && r.w <= c.w * 100 && r.h <= c.h * 100)) return;
    const [ew, eh] = envoltorio({ ...r, giro: ed.giro * RAD });
    const lx = (c.w + ew) / 2 - Math.min(minimo, ew), ly = (c.h + eh) / 2 - Math.min(minimo, eh);
    const cx = entre(r.cx, -lx, lx), cy = entre(r.cy, -ly, ly);
    ed.livre = [(cx - c.x) / c.w, (cy - c.y) / c.h, r.w / c.w, r.h / c.h];
  };
  /** Aumenta ou diminui em volta de um ponto, mantendo a proporção. */
  const ampliar = (f, [px, py]) => { const e = lugar(); mover({ cx: px + (e.cx - px) * f, cy: py + (e.cy - py) * f, w: e.w * f, h: e.h * f }); };

  /** Ponto do mouse no desenho; `naForma` tira o giro dela. */
  const pontoTela = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(tela.getScreenCTM().inverse()); return [p.x, p.y]; };
  const naForma = (ev) => rodar(pontoTela(ev), -forma.angulo);

  const zoom = (f, [px, py] = [vista.x, vista.y]) => {
    if (!forma) return;
    const z = entre(vista.z * f, .25, 16), k = vista.z / z;
    vista = { z, x: px + (vista.x - px) * k, y: py + (vista.y - py) * k };
    atualizar();
  };

  // ---------- Recorte ----------
  const MINIMO = 16; // pixels da imagem
  const cortar = ([hx, hy], r0, dx, dy) => {
    const { w: W, h: H } = forma.imagem, p = recorte.prop;
    if (!hx && !hy) return { ...r0, x: entre(r0.x + dx, 0, W - r0.w), y: entre(r0.y + dy, 0, H - r0.h) };
    let x1 = r0.x, y1 = r0.y, x2 = r0.x + r0.w, y2 = r0.y + r0.h;
    if (hx < 0) x1 = entre(x1 + dx, 0, x2 - MINIMO); if (hx > 0) x2 = entre(x2 + dx, x1 + MINIMO, W);
    if (hy < 0) y1 = entre(y1 + dy, 0, y2 - MINIMO); if (hy > 0) y2 = entre(y2 + dy, y1 + MINIMO, H);
    if (!p) return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    // Proporção presa: o lado oposto fica parado; numa borda, cresce igual para os dois lados.
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const tetoW = hx < 0 ? x2 : hx > 0 ? W - x1 : 2 * Math.min(cx, W - cx), tetoH = hy < 0 ? y2 : hy > 0 ? H - y1 : 2 * Math.min(cy, H - cy);
    const pedido = !hx ? (y2 - y1) * p : !hy ? x2 - x1 : Math.max(x2 - x1, (y2 - y1) * p);
    const w = entre(pedido, Math.max(MINIMO, MINIMO * p), Math.min(tetoW, tetoH * p)), h = w / p;
    return { x: hx < 0 ? x2 - w : hx > 0 ? x1 : cx - w / 2, y: hy < 0 ? y2 - h : hy > 0 ? y1 : cy - h / 2, w, h };
  };
  const recortar = () => {
    if (!pode() || recorte) return;
    const { w: W, h: H } = forma.imagem, [x, y, w, h] = ed.corte;
    recorte = { r: { x: x * W, y: y * H, w: w * W, h: h * H }, prop: null, nome: 'livre' };
    vista = { z: 1, x: 0, y: 0 };
    atualizar();
  };
  /** Prende a proporção e põe o maior recorte possível perto do centro atual. */
  const proporcao = (nome, valor) => {
    const { w: W, h: H } = forma.imagem, r = recorte.r;
    recorte.nome = nome;
    recorte.prop = valor === 'forma' ? (Math.abs(Math.sin(ed.giro * RAD)) > .7 ? forma.altura / forma.largura : forma.largura / forma.altura) : valor === 'original' ? W / H : valor;
    if (recorte.prop) {
      const w = Math.min(W, H * recorte.prop), h = w / recorte.prop;
      recorte.r = { w, h, x: entre(r.x + r.w / 2 - w / 2, 0, W - w), y: entre(r.y + r.h / 2 - h / 2, 0, H - h) };
    }
    atualizar();
  };
  const sairDoRecorte = (vale) => {
    if (!recorte) return;
    const { w: W, h: H } = forma.imagem, r = recorte.r;
    recorte = null;
    vista = { z: 1, x: 0, y: 0 };
    if (vale) mudar(() => {
      // Pixels inteiros, para o Affinity cortar exatamente o que a prévia mostra.
      const x = Math.round(r.x), y = Math.round(r.y), w = Math.max(1, Math.min(W - x, Math.round(r.w))), h = Math.max(1, Math.min(H - y, Math.round(r.h)));
      const antes = ed.corte, corte = [x / W, y / H, w / W, h / H];
      if (ed.livre) {
        // Posição feita à mão: o que continua aparecendo não sai do lugar.
        const e = lugar(), LW = e.w / antes[2], LH = e.h / antes[3];
        const d = [0, 1].map((k) => ((corte[k] + corte[k + 2] / 2) - (antes[k] + antes[k + 2] / 2)) * [LW, LH][k] * (ed.espelho[k] ? -1 : 1));
        const [dx, dy] = rodar(d, e.giro);
        ed.corte = corte;
        mover({ cx: e.cx + dx, cy: e.cy + dy, w: LW * corte[2], h: LH * corte[3] });
      } else ed.corte = corte;
    }); else atualizar();
  };

  // ---------- Mouse ----------
  const arrastar = (ev) => {
    const g = gesto;
    if (g.tipo === 'vista') {
      vista = { ...vista, x: g.vista.x - (ev.clientX - g.tela[0]) * escala(), y: g.vista.y - (ev.clientY - g.tela[1]) * escala() };
      desenhar();
      return;
    }
    if (g.tipo === 'corte') {
      const [x, y] = pontoTela(ev);
      recorte.r = cortar(g.pega, g.r, x - g.x0, y - g.y0);
      atualizar();
      return;
    }
    const [x, y] = naForma(ev), { e } = g, c = caixa(), ima = 7 * escala();
    if (g.tipo === 'girar') {
      const a = Math.atan2(y - e.cy, x - e.cx) / RAD + 90;
      // Shift anda de 15 em 15. Perto dos ângulos retos, encosta; Alt solta.
      const perto = Math.round(a / 45) * 45;
      ed.giro = normal(ev.shiftKey ? Math.round(a / 15) * 15 : !ev.altKey && Math.abs(a - perto) < 2 ? perto : Math.round(a * 10) / 10);
    } else if (g.tipo === 'mover') {
      const [ew, eh] = envoltorio(e);
      // Perto do centro ou das bordas da forma, a imagem encosta. Alt solta o ímã.
      const colar = (v, tam, total) => (ev.altKey ? v : [0, (tam - total) / 2, (total - tam) / 2].find((a) => Math.abs(a - v) < ima) ?? v);
      mover({ ...e, cx: colar(e.cx + x - g.x0, ew, c.w), cy: colar(e.cy + y - g.y0, eh, c.h) });
    } else {
      // O canto oposto fica parado. Shift libera a proporção.
      const [i, j] = CANTOS[g.i], [dx, dy] = rodar([x - g.x0, y - g.y0], -e.giro);
      let w = e.w + dx * i, h = e.h + dy * j;
      if (!ev.shiftKey) { const f = Math.max(w / e.w, h / e.h); w = e.w * f; h = e.h * f; }
      const [ax, ay] = rodar([(w - e.w) / 2 * i, (h - e.h) / 2 * j], e.giro);
      mover({ cx: e.cx + ax, cy: e.cy + ay, w, h });
    }
    if (!g.marcado && retrato() !== g.antes) { marcar(g.antes); g.marcado = true; }
    atualizar();
  };
  const soltar = () => { if (!gesto) return; gesto = null; tela.classList.remove('arrastando'); atualizar(); };
  tela.addEventListener('pointerdown', (ev) => {
    if (!pode() || gesto || ev.button > 1) return;
    ev.preventDefault();
    tela.focus({ preventScroll: true });
    const { acao, i } = ev.target.dataset;
    if (ev.button === 1 || espaco) gesto = { tipo: 'vista', tela: [ev.clientX, ev.clientY], vista };
    else if (recorte) { const [x0, y0] = pontoTela(ev); gesto = { tipo: 'corte', x0, y0, r: recorte.r, pega: acao ? [...CANTOS, ...LADOS][i] : [0, 0] }; }
    else { const [x0, y0] = naForma(ev); gesto = { tipo: acao || 'mover', i: Number(i), x0, y0, e: lugar(), antes: retrato() }; }
    tela.setPointerCapture(ev.pointerId);
    tela.classList.toggle('arrastando', !acao);
  });
  tela.addEventListener('pointermove', (ev) => { if (gesto) arrastar(ev); });
  for (const fim of ['pointerup', 'pointercancel', 'lostpointercapture']) tela.addEventListener(fim, soltar);
  // A roda aproxima a vista. Com Ctrl, muda o tamanho da imagem.
  tela.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    if (!pode() || gesto) return;
    const f = Math.exp(-ev.deltaY / 600);
    if (ev.ctrlKey && !recorte) mudar(() => ampliar(f, naForma(ev))); else zoom(f, pontoTela(ev));
  }, { passive: false });
  tela.addEventListener('keydown', (ev) => {
    if (!pode()) return;
    if (ev.key === ' ') { espaco = true; tela.classList.add('mao'); ev.preventDefault(); return; }
    if (ev.ctrlKey || ev.altKey || gesto) return;
    const passo = (ev.shiftKey ? 10 : 1) * escala(), n = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (recorte) { if (!n) return; recorte.r = cortar([0, 0], recorte.r, n[0] * passo, n[1] * passo); atualizar(); }
    else if (n) mudar(() => { const e = lugar(); mover({ ...e, cx: e.cx + n[0] * passo, cy: e.cy + n[1] * passo }); });
    else if (['+', '=', '-'].includes(ev.key)) mudar(() => { const e = lugar(); ampliar(ev.key === '-' ? 1 / 1.03 : 1.03, [e.cx, e.cy]); });
    else return;
    ev.preventDefault();
  });
  const soltarMao = () => { espaco = false; tela.classList.remove('mao'); };
  tela.addEventListener('keyup', (ev) => { if (ev.key === ' ') soltarMao(); });
  tela.addEventListener('blur', soltarMao);
  new ResizeObserver(() => { if (forma && !gesto) desenhar(); }).observe(tela);

  // ---------- O que a janela usa ----------
  return {
    desenhar,
    abrir: (ajuste) => { forma = ultima = null; foto = ''; travado = false; modo = ajuste; ed = nova(); passado = []; futuro = []; recorte = null; vista = { z: 1, x: 0, y: 0 }; desenhar(); },
    /** Forma lida no Affinity, ou `null`. Outra forma, ou a mesma com outra medida: a posição feita à mão não serve mais. */
    usarForma: (lida) => {
      const mudou = ultima && lida && ['largura', 'altura', 'angulo', 'contorno'].some((k) => ultima[k] !== lida[k]);
      if (forma && lida && !mudou) return;
      if (mudou) { ed.livre = null; passado = []; futuro = []; }
      if (mudou || !lida) recorte = null;
      forma = lida; gesto = null;
      ultima = lida || ultima;
      desenhar();
    },
    usarFoto: (f) => { foto = f; desenhar(); },
    travar: (v) => { travado = v; },
    get modo() { return ed.livre ? null : modo; },
    ajuste: () => modo,
    ajustar: (m) => mudar(() => { modo = m; ed.livre = null; }),
    recortando: () => recorte && { nome: recorte.nome, w: Math.round(recorte.r.w), h: Math.round(recorte.r.h) },
    recortar, proporcao, sairDoRecorte,
    girar: (graus) => mudar(() => { ed.giro = normal(ed.giro + graus); }),
    angulo: (v) => mudar(() => { ed.giro = normal(Math.round(v * 10) / 10); }),
    /** Deixa a imagem reta na página, mesmo com a forma inclinada. */
    endireitar: () => mudar(() => { ed.giro = normal(-forma.angulo / RAD); }),
    espelhar: (k) => mudar(() => { ed.espelho[k] = !ed.espelho[k]; }),
    centralizar: () => mudar(() => { const e = lugar(); if (ed.livre) mover({ ...e, cx: 0, cy: 0 }); }),
    recomecar: () => mudar(() => { ed = nova(); }),
    desfazer: () => { if (!pode() || recorte || !passado.length) return; futuro.push(retrato()); repor(passado.pop()); atualizar(); },
    refazer: () => { if (!pode() || recorte || !futuro.length) return; passado.push(retrato()); repor(futuro.pop()); atualizar(); },
    zoom, enquadrar: () => { vista = { z: 1, x: 0, y: 0 }; atualizar(); },
    situacao: () => ({ giro: ed.giro, espelho: ed.espelho, zoom: vista.z, desfaz: passado.length > 0, refaz: futuro.length > 0, inclinada: Math.abs(forma?.angulo || 0) > 1e-6, mexida: JSON.stringify(ed) !== JSON.stringify(nova()) }),
    medidas: () => { const e = lugar(), mm = forma.mm[0] / forma.largura; return { ...e, ppi: Math.min(tamanho().w / e.w, tamanho().h / e.h) / mm * 25.4 }; },
    edicao: () => ({ livre: ed.livre, corte: ed.corte, giro: ed.giro * RAD, espelho: ed.espelho }),
  };
};
