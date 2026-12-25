// Roda dentro do site, na tela de cada conta. Acha a imagem original e põe os botões do app.
// Regras: só lê respostas que a página já pediu; só age com clique real; nunca aperta Generate.
(() => {
  'use strict';
  if (window.top !== window || window.__multiPicsart) return;
  const invocar = window.__TAURI_INTERNALS__?.invoke;
  if (!invocar) return;

  // ---------- Textos ----------
  let tabela = null;
  let idioma = 'pt-BR';
  const t = (chave, v = {}) => {
    const s = tabela?.[idioma]?.pagina?.[chave] ?? tabela?.['pt-BR']?.pagina?.[chave] ?? '';
    return s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  };

  // ---------- Achar o original ----------
  const doPicsart = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)picsart\.com$/.test(x.hostname); } catch { return false; } };
  const semParametros = (u) => { try { const x = new URL(u, location.href); return x.origin + x.pathname; } catch { return ''; } };
  const originais = new Map(); // endereço da prévia, sem parâmetros -> original

  const lerArquivo = (o) => {
    const url = o.sourceUrl || o.originalUrl;
    if (typeof url !== 'string' || !doPicsart(url)) return null;
    const previa = typeof o.preview?.url === 'string' ? semParametros(o.preview.url) : '';
    const bytes = Number.isSafeInteger(o.sizeInBytes) && o.sizeInBytes > 0 ? o.sizeInBytes : null;
    return { url, previa, bytes, nome: typeof o.name === 'string' ? o.name : '' };
  };
  const guardar = (dado, nivel = 0) => {
    if (!dado || typeof dado !== 'object' || nivel > 8) return;
    if (Array.isArray(dado)) { dado.forEach((x) => guardar(x, nivel + 1)); return; }
    const a = lerArquivo(dado);
    if (a?.previa) { originais.set(a.previa, a); return; }
    Object.values(dado).forEach((x) => guardar(x, nivel + 1));
  };
  const interessa = (u) => { try { const x = new URL(u, location.href); return doPicsart(x.href) && x.pathname.includes('/cloud-storage/') && x.pathname.includes('/files'); } catch { return false; } };

  const fetchDoSite = window.fetch;
  window.fetch = function (...args) {
    const p = Reflect.apply(fetchDoSite, this, args);
    p.then((r) => { if (r.ok && interessa(r.url)) r.clone().json().then((j) => { guardar(j); agendar(); }, () => {}); }, () => {});
    return p;
  };
  const enviarDoSite = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      if (!interessa(this.responseURL)) return;
      try { guardar(this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); agendar(); } catch { /* resposta que não é JSON */ }
    });
    return Reflect.apply(enviarDoSite, this, args);
  };

  // Reserva: as propriedades do React no elemento e nos pais próximos.
  const peloReact = (img, base) => {
    const chave = Object.keys(img).find((k) => k.startsWith('__reactFiber$'));
    let f = chave && img[chave];
    for (let i = 0; f && i < 15; i++, f = f.return) {
      const p = f.memoizedProps;
      if (!p || typeof p !== 'object') continue;
      for (const o of [p.file, p.item, p.image, p.asset, p]) {
        const a = o && typeof o === 'object' ? lerArquivo(o) : null;
        // Só vale se for comprovadamente desta imagem.
        if (a && (a.previa === base || semParametros(a.url) === base)) return a;
      }
    }
    return null;
  };
  const originalDe = (img) => {
    const src = img?.currentSrc || img?.src;
    if (!src) return null;
    const base = semParametros(src);
    return originais.get(base) || [...originais.values()].find((a) => semParametros(a.url) === base) || peloReact(img, base);
  };

  // ---------- Buscar pela própria página, sem cookies ----------
  const PARTE = 3 * 1024 * 1024;
  const prontos = new Set();
  const buscas = new Map();
  const emTexto = (blob) => new Promise((ok, erro) => {
    const l = new FileReader();
    l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1));
    l.onerror = () => erro('rede');
    l.readAsDataURL(blob);
  });
  const buscar = async (a) => {
    const id = await invocar('entrega_inicio', { url: a.url, nome: a.nome, bytes: a.bytes });
    if (id === null) return;
    try {
      let blob;
      try {
        const r = await fetchDoSite.call(window, a.url, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!r.ok) throw 0;
        blob = await r.blob();
      } catch { throw 'rede'; }
      for (let i = 0; i < blob.size; i += PARTE) await invocar('entrega_parte', { id, dados: await emTexto(blob.slice(i, i + PARTE)) });
      await invocar('entrega_fim', { id });
    } catch (e) { invocar('entrega_cancelar', { id }).catch(() => {}); throw e; }
  };
  const garantir = (a) => {
    if (!buscas.has(a.url)) {
      buscas.set(a.url, buscar(a).then(() => { prontos.add(a.url); atualizarArrasto(); }).finally(() => buscas.delete(a.url)));
    }
    return buscas.get(a.url);
  };

  // ---------- Peças visuais (Shadow DOM: o estilo do site não interfere) ----------
  const DESENHOS = {
    copiar: ['M9.5 7h5A2.5 2.5 0 0 1 17 9.500v5a2.500 2.500 0 0 1-2.500 2.500h-5A2.500 2.500 0 0 1 7 14.500v-5A2.500 2.500 0 0 1 9.500 7Z', 'M13 4.500A1.500 1.500 0 0 0 11.500 3h-6A2.500 2.500 0 0 0 3 5.500v6A1.500 1.500 0 0 0 4.500 13', 'm9.700 12.200 1.700 1.700 3-3.300'],
    baixar: ['M10 3v9', 'm6.500 8.700 3.500 3.500 3.500-3.500', 'M3.500 13.500v1A2.500 2.500 0 0 0 6 17h8a2.500 2.500 0 0 0 2.500-2.500v-1'],
    ok: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm7.200 10.200 2 2 3.700-4'],
    erro: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'M10 6.500v4', 'M10 13.300h.01'],
  };
  const icone = (nome) => {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    DESENHOS[nome].forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); });
    return s;
  };
  const el = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos); return e; };
  const folha = new CSSStyleSheet();
  folha.replaceSync(`
    :host{--botao:#2F2F2F;--hover:#3B3B3B;--borda:#3B3B3B;--texto:#fff;--t2:#B3B3B3;--ok:#24C7C2;--erro:#FF6B6B;color:var(--texto)}
    :host([claro]){--botao:#ECECEC;--hover:#E0E0E0;--borda:#D9D9D9;--texto:#121212;--t2:#4D4D4D;--ok:#00736F;--erro:#C62828}
    *{box-sizing:border-box}
    .grupo{display:flex;flex-direction:column;gap:8px;width:100%;margin:0 0 8px}
    button{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:40px;padding:0 16px;border:0;border-radius:20px;background:var(--botao);color:var(--texto);font:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:background .15s}
    button:hover{background:var(--hover)}
    button.principal{background:#FF47FF;color:#000}
    button.principal:hover{background:#FF6BFF}
    button:focus-visible{outline:2px solid #42C6FF;outline-offset:2px}
    button[disabled]{opacity:.6;cursor:default}
    .dica{margin:0;font-size:12px;text-align:center;color:var(--t2)}
    .aviso{position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;max-width:min(480px,90vw);padding:12px 16px;border:1px solid var(--borda);border-radius:16px;background:var(--botao);font-size:14px;line-height:1.4}
    .aviso.topo{bottom:auto;top:24px}
    .aviso b{display:block;font-weight:700}.aviso span span{color:var(--t2)}
    .aviso .ok{color:var(--ok)}.aviso .erro{color:var(--erro)}
    .aviso svg{flex:none}
    .menu{position:fixed;z-index:2147483647;min-width:200px;padding:6px;border:1px solid var(--borda);border-radius:16px;background:var(--botao)}
    .menu button{justify-content:flex-start;border-radius:8px;background:transparent;font-weight:500}
    .menu button:hover{background:var(--hover)}
    .foto{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#000;font-size:18px;font-weight:700}
    .grande{font-size:18px}
    @media (prefers-reduced-motion:reduce){*{transition:none!important}}`);
  const siteClaro = () => {
    const c = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)?.map(Number);
    return !!c && c[3] !== 0 && (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 140;
  };
  const caixa = () => {
    const h = document.createElement('div');
    const r = h.attachShadow({ mode: 'closed' });
    r.adoptedStyleSheets = [folha];
    h.toggleAttribute('claro', siteClaro());
    return [h, r];
  };

  // ---------- Avisos ----------
  let avisoAtual = null;
  const mostrar = (conteudo, classe, ms) => {
    avisoAtual?.remove();
    const [h, r] = caixa();
    const a = el('div', 'aviso ' + classe, ...conteudo);
    a.setAttribute('role', 'status');
    r.append(a);
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    (document.fullscreenElement || document.body).append(h);
    avisoAtual = h;
    if (ms) setTimeout(() => h.remove(), ms);
  };
  const aviso = (chave, tipo = 'ok', v = {}) => {
    const i = el('span', tipo, icone(tipo === 'erro' ? 'erro' : 'ok'));
    const detalhe = t(chave + 'Detalhe', v);
    mostrar([i, el('span', '', el('b', '', t(chave, v)), ...(detalhe ? [el('span', '', detalhe)] : []))], '', tipo === 'espera' ? 0 : 4500);
  };
  const erro = (e) => { const c = 'erro_' + (typeof e === 'string' ? e : 'interno'); aviso(t(c) ? c : 'erro_interno', 'erro'); };

  // ---------- Ações ----------
  let ocupado = false;
  const agir = async (a, acao) => {
    if (!a) { aviso('semOriginal', 'erro'); return; }
    if (ocupado) return;
    ocupado = true;
    try {
      aviso(acao === 'copiar' ? 'copiando' : 'buscando', 'espera');
      await garantir(a);
      if (acao === 'copiar') {
        const m = await invocar('copiar', { url: a.url });
        aviso('copiado', 'ok', m);
      } else {
        avisoAtual?.remove();
        if (await invocar('baixar', { url: a.url })) aviso('salvo');
      }
    } catch (e) { erro(e); } finally { ocupado = false; }
  };

  // ---------- Botões no painel da imagem ----------
  const visivel = (i) => { const r = i.getBoundingClientRect(); return r.width * r.height; };
  const imagemDoPainel = () => {
    let n = document.querySelector('[data-testid="generation-download"]');
    for (let i = 0; n && n !== document.body && i < 20; i++, n = n.parentElement) {
      const imgs = [...n.querySelectorAll('img')].filter((x) => visivel(x) > 40000).sort((a, b) => visivel(b) - visivel(a));
      // A maior imagem do painel é a aberta. Se ela não for conhecida, não troca por outra.
      if (imgs.length) return imgs[0];
    }
    return null;
  };
  let grupo = null, dica = null, preparada = '';
  const montar = () => {
    const ancora = document.querySelector('[data-testid="generation-download"]');
    if (!ancora) { grupo?.remove(); grupo = null; preparada = ''; return; }
    if (!grupo?.isConnected) {
      let linha = ancora;
      for (let i = 0; i < 4 && linha.parentElement; i++) {
        const s = getComputedStyle(linha.parentElement);
        if (!(s.display.includes('flex') && s.flexDirection.startsWith('row')) && !s.display.includes('grid')) break;
        linha = linha.parentElement;
      }
      const [h, r] = caixa();
      const botao = (nome, chave, classe) => {
        const b = el('button', classe, icone(nome), t(chave));
        b.type = 'button';
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.isTrusted) agir(originalDe(imagemDoPainel()), nome);
        });
        return b;
      };
      dica = el('p', 'dica');
      r.append(el('div', 'grupo', botao('copiar', 'copiar', 'principal'), botao('baixar', 'baixar', ''), dica));
      h.style.width = '100%';
      linha.before(h);
      grupo = h;
    }
    grupo.toggleAttribute('claro', siteClaro());
    // Deixa o original pronto em segundo plano: o Windows exige isso para arrastar.
    const a = originalDe(imagemDoPainel());
    if (a && a.url !== preparada) { preparada = a.url; garantir(a).catch(() => {}); }
    atualizarArrasto();
  };
  const atualizarArrasto = () => {
    if (!dica) return;
    const img = imagemDoPainel();
    const a = originalDe(img);
    const texto = !a ? '' : prontos.has(a.url) ? t('arraste') : buscas.has(a.url) ? t('preparando') : '';
    if (dica.textContent !== texto) dica.textContent = texto;
    if (img && a && !img.draggable) img.draggable = true;
  };

  // ---------- Quem está logado ----------
  let ultimaIdentidade = '';
  const identificar = () => {
    const b = document.querySelector('[data-testid="boards-sidebar-profile-button"]');
    const nome = b?.textContent.match(/@[\p{L}\p{N}._-]+/u)?.[0];
    if (!nome) return;
    const foto = (b.querySelector('[data-testid="avatar-image"] img, img[data-testid="avatar-image"]') || document.querySelector('img[data-testid="avatar-image"]'))?.src || null;
    if (ultimaIdentidade === nome + foto) return;
    ultimaIdentidade = nome + foto;
    invocar('identidade', { nome, foto }).catch(() => {});
  };

  // ---------- Botão direito, arrastar e atalhos ----------
  const imagemEm = (e) => document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.tagName === 'IMG' && originalDe(x));
  let menu = null;
  const fecharMenu = () => { menu?.remove(); menu = null; };
  document.addEventListener('contextmenu', (e) => {
    fecharMenu();
    const a = e.isTrusted && originalDe(imagemEm(e));
    if (!a) return;
    e.preventDefault(); e.stopPropagation();
    const [h, r] = caixa();
    const item = (nome) => {
      const b = el('button', '', icone(nome), t(nome));
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', (c) => { fecharMenu(); if (c.isTrusted) agir(a, nome); });
      return b;
    };
    const m = el('div', 'menu', item('copiar'), item('baixar'));
    m.setAttribute('role', 'menu');
    r.append(m);
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    document.body.append(h);
    m.style.left = Math.min(e.clientX, innerWidth - m.offsetWidth - 8) + 'px';
    m.style.top = Math.min(e.clientY, innerHeight - m.offsetHeight - 8) + 'px';
    menu = h;
    m.firstChild.focus();
  }, true);
  document.addEventListener('pointerdown', (e) => { if (menu && e.target !== menu) fecharMenu(); }, true);

  document.addEventListener('dragstart', (e) => {
    const a = e.isTrusted && originalDe(imagemEm(e));
    if (!a) return;
    e.preventDefault(); e.stopPropagation();
    if (prontos.has(a.url)) {
      invocar('arrastar', { url: a.url }).catch((x) => {
        // Saiu da memória do app: busca de novo para a próxima tentativa.
        if (x !== 'entrega') { erro(x); return; }
        prontos.delete(a.url); garantir(a).catch(() => {}); aviso('preparandoArraste');
      });
    } else { garantir(a).then(() => aviso('arraste'), erro); aviso('preparandoArraste'); }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu) { fecharMenu(); return; }
    if (!e.isTrusted || !e.ctrlKey || e.altKey || e.repeat) return;
    if (e.shiftKey && e.code === 'KeyC') { e.preventDefault(); e.stopPropagation(); copiarAtual(); }
    const n = !e.shiftKey && /^Digit([1-5])$/.exec(e.code)?.[1];
    if (n) { e.preventDefault(); e.stopPropagation(); invocar('atalho_conta', { id: Number(n) }).catch(() => {}); }
  }, true);

  const copiarAtual = () => {
    const img = imagemDoPainel();
    if (!img) { aviso('abraImagem', 'erro'); return; }
    agir(originalDe(img), 'copiar');
  };

  // ---------- Observação da página, com pausa de 150 ms ----------
  let espera = 0;
  const agendar = () => { if (!espera) espera = setTimeout(() => { espera = 0; if (!document.body) return; try { montar(); identificar(); } catch { /* o site mudou: os botões da barra continuam */ } }, 150); };
  const observar = () => { new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] }); agendar(); };
  if (document.documentElement) observar(); else document.addEventListener('DOMContentLoaded', observar);

  // ---------- O que o app chama ----------
  const CORES = ['#FF47FF', '#42C6FF', '#24C7C2', '#FFB340', '#A78BFA'];
  Object.defineProperty(window, '__multiPicsart', { value: Object.freeze({
    copiarAtual,
    aviso: (c, tipo) => aviso(c, tipo),
    voceEsta: (nome, id) => {
      const rotulo = nome || t('conta', { n: id });
      const f = el('span', 'foto', rotulo.replace('@', '').charAt(0).toUpperCase());
      f.style.background = CORES[id - 1];
      mostrar([f, el('span', '', el('span', '', t('voceEsta')), el('b', 'grande', rotulo))], 'topo', 1800);
    },
    textos: (nova, escolha) => {
      tabela = nova;
      const s = navigator.language;
      idioma = escolha !== 'sistema' ? escolha : nova[s] ? s : s.startsWith('pt') ? 'pt-PT' : s.startsWith('es') ? 'es' : 'en';
      grupo?.remove(); grupo = null; agendar();
    },
  }) });
})();
