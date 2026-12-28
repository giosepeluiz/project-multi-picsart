// Roda dentro do site, na tela de cada conta: imagem original, perfis de geração e última configuração.
// Regras: só lê respostas que a página já pediu; só age com clique real; nunca aperta Generate.
(() => {
  'use strict';
  if (window.top !== window || window.__multiPicsart) return;
  // No Android, a ponte vem de `android/ponte.js`, que envolve este arquivo. O resto é o mesmo código.
  const celular = typeof ponteAndroid === 'function';
  const invocar = celular ? ponteAndroid : window.__TAURI_INTERNALS__?.invoke;
  if (!invocar) return;

  // ---------- Idioma do site ----------
  // O site escolhe o idioma uma vez, ao abrir: primeiro pelos cookies "language" da conta, depois pelo navegador.
  // Aqui os dois respondem com o idioma do app. Só a leitura muda: nenhum cookie é gravado. "Automático" deixa como está.
  const linguasDoPC = Object.freeze([...(navigator.languages?.length ? navigator.languages : [navigator.language || 'en'])]);
  const curta = (l) => l.split('-')[0].toLowerCase();
  const cookies = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  let doApp = null, aberta = null;
  const linguas = () => (doApp ? Object.freeze([doApp]) : linguasDoPC);
  /** O idioma que o site usa se abrir agora. */
  const doSite = () => curta(doApp || /(?:^|; )language=([a-z]{2})/i.exec(cookies.get.call(document))?.[1] || linguasDoPC[0]);
  /** Primeira leitura do site: vale a escolha mais nova, que o app deixa pronta em `__mpIdioma` a cada troca. */
  const lido = (ler) => {
    const novo = window.__mpIdioma;
    if (novo) { delete window.__mpIdioma; definirLingua(novo.v); }
    aberta ??= doSite();
    return ler();
  };
  for (const [nome, ler] of [['language', () => lido(() => linguas()[0])], ['languages', () => lido(linguas)]]) {
    Object.defineProperty(Navigator.prototype, nome, { configurable: true, enumerable: true, get: ler });
  }
  Object.defineProperty(Document.prototype, 'cookie', {
    ...cookies,
    get() {
      const c = cookies.get.call(this);
      return lido(() => (doApp ? c.replace(/(^|; )(language|currentLanguage)=[^;]*/g, `$1$2=${curta(doApp)}`) : c));
    },
  });
  const definirLingua = (escolha) => { doApp = !escolha || escolha === 'sistema' ? null : escolha; };
  /** O idioma mudou nas configurações: recarrega o site, menos quando há texto, anexo ou geração que se perderia. */
  const linguaMudou = () => {
    delete window.__mpIdioma; // já aplicada nesta página
    if (!aberta || aberta === doSite()) return;
    if (ocupada()) aviso('idiomaDepois'); else location.reload();
  };
  /**
   * A página terminou de abrir depois de uma troca: confere, porque o aviso se perde se o site ainda não existia.
   * O app chama só nas primeiras aberturas depois da troca, para nunca recarregar em círculo.
   */
  const linguaCerta = () => { if (doApp) linguaMudou(); };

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

  /** Como a imagem foi gerada: o site guarda junto dela o modelo, o prompt e as opções. */
  const lerFicha = (atributos) => {
    const v = Array.isArray(atributos) ? Object.fromEntries(atributos.map((x) => [x?.property, x?.value])) : atributos || {};
    try {
      const p = JSON.parse(v.aiSDKPayload);
      return typeof v.model === 'string' && p && typeof p === 'object' ? { modelo: v.model, texto: typeof p.prompt === 'string' ? p.prompt : '', opcoes: p } : null;
    } catch { return null; }
  };
  const lerArquivo = (o) => {
    const url = o.sourceUrl || o.originalUrl;
    if (typeof url !== 'string' || !doPicsart(url)) return null;
    const previa = typeof o.preview?.url === 'string' ? semParametros(o.preview.url) : '';
    const bytes = Number.isSafeInteger(o.sizeInBytes) && o.sizeInBytes > 0 ? o.sizeInBytes : null;
    return { url, previa, mini: previa && doPicsart(o.preview.url) ? o.preview.url : null, bytes, nome: typeof o.name === 'string' ? o.name : '', ficha: lerFicha(o.attributes) };
  };
  const guardar = (dado, nivel = 0) => {
    if (!dado || typeof dado !== 'object' || nivel > 8) return;
    if (Array.isArray(dado)) { dado.forEach((x) => guardar(x, nivel + 1)); return; }
    const a = lerArquivo(dado);
    if (a?.previa) { originais.set(a.previa, a); return; }
    Object.values(dado).forEach((x) => guardar(x, nivel + 1));
  };
  // Saldo de créditos: só vai para o app depois de saber de quem é.
  let saldo = null;
  const enviarSaldo = () => { if (saldo && ultimoNome) invocar('creditos', saldo).catch(() => {}); };
  const lerCreditos = (j) => {
    const r = j?.status === 'success' && j.response;
    const n = r ? r.credits + (r.addonCredits || 0) : NaN;
    if (!Number.isFinite(n) || n < 0) return;
    saldo = { saldo: Math.floor(n), renova: typeof r.renewDate === 'string' ? r.renewDate : null };
    enviarSaldo();
  };
  /** O que fazer com uma resposta do site. Nada, na maioria das vezes. */
  const destino = (u) => {
    try {
      const x = new URL(u, location.href), p = x.pathname;
      if (!doPicsart(x.href)) return null;
      return p.endsWith('/guard/credits') ? lerCreditos : p.includes('/cloud-storage/') && p.includes('/files') ? (j) => { guardar(j); agendar(); } : null;
    } catch { return null; }
  };

  const fetchDoSite = window.fetch;
  window.fetch = function (...args) {
    const p = Reflect.apply(fetchDoSite, this, args);
    p.then((r) => { const f = r.ok && destino(r.url); if (f) r.clone().json().then(f).catch(() => {}); }, () => {});
    return p;
  };
  const enviarDoSite = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      const f = destino(this.responseURL);
      try { f?.(this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); } catch { /* resposta que não é JSON */ }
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
  /** De uma foto ou de um vídeo da página. O vídeo pode ser conhecido pelo arquivo ou pela capa. */
  const originalDe = (no) => {
    for (const src of [no?.currentSrc || no?.src, no?.poster]) {
      const base = src && semParametros(src);
      const a = base && (originais.get(base) || [...originais.values()].find((x) => semParametros(x.url) === base) || peloReact(no, base));
      if (a) return a;
    }
    return null;
  };
  const ehVideo = (a) => !!a && /\.(mp4|m4v|mov|webm)$/i.test(semParametros(a.url));

  // ---------- Buscar pela própria página, sem cookies ----------
  const PARTE = 3 * 1024 * 1024;
  const prontos = new Set();
  const medidas = new Map(); // endereço do original -> largura e altura, que só se sabem depois de ele chegar
  const buscas = new Map();
  const emTexto = (blob) => new Promise((ok, erro) => {
    const l = new FileReader();
    l.onload = () => ok(l.result.slice(l.result.indexOf(',') + 1));
    l.onerror = () => erro('rede');
    l.readAsDataURL(blob);
  });
  const buscar = async (a) => {
    const id = await invocar('entrega_inicio', { url: a.url, nome: a.nome, bytes: a.bytes });
    if (typeof id === 'object') { medidas.set(a.url, id); return; } // já estava guardado
    try {
      let blob;
      try {
        const r = await fetchDoSite.call(window, a.url, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(180000) });
        if (!r.ok) throw 0;
        blob = await r.blob();
      } catch { throw 'rede'; }
      for (let i = 0; i < blob.size; i += PARTE) await invocar('entrega_parte', { id, dados: await emTexto(blob.slice(i, i + PARTE)) });
      medidas.set(a.url, await invocar('entrega_fim', { id }));
    } catch (e) { invocar('entrega_cancelar', { id }).catch(() => {}); throw e; }
  };
  const garantir = (a) => {
    if (!buscas.has(a.url)) {
      buscas.set(a.url, buscar(a).then(() => { prontos.add(a.url); }).finally(() => { buscas.delete(a.url); atualizarArrasto(); }));
    }
    return buscas.get(a.url);
  };

  // ---------- Peças visuais (Shadow DOM: o estilo do site não interfere) ----------
  const DESENHOS = {
    copiar: ['M9.5 7h5A2.5 2.5 0 0 1 17 9.500v5a2.500 2.500 0 0 1-2.500 2.500h-5A2.500 2.500 0 0 1 7 14.500v-5A2.500 2.500 0 0 1 9.500 7Z', 'M13 4.500A1.500 1.500 0 0 0 11.500 3h-6A2.500 2.500 0 0 0 3 5.500v6A1.500 1.500 0 0 0 4.500 13', 'm9.700 12.200 1.700 1.700 3-3.300'],
    baixar: ['M10 3v9', 'm6.500 8.700 3.500 3.500 3.500-3.500', 'M3.500 13.500v1A2.500 2.500 0 0 0 6 17h8a2.500 2.500 0 0 0 2.500-2.500v-1'],
    reduzir: ['m16.500 3.500-5 5M11.500 4.500v4h4', 'm3.500 16.500 5-5M8.500 15.500v-4h-4'],
    abaixo: ['m5.500 8 4.500 4.500L14.500 8'],
    adiante: ['m8 5.500 4.500 4.500L8 14.500'],
    atras: ['M12 5.500 7.500 10l4.500 4.500'],
    ok: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm7.200 10.200 2 2 3.700-4'],
    affinity: ['M4.4 3C6.5 2.3 8.6 1.95 10.96 1.95C14.72 1.95 17 3.18 17 5.19C17 7.29 14.9 8.16 12.8 9.13C9.47 10.7 7.64 11.84 7.64 13.5C7.64 14.38 8.16 14.81 9.04 14.81C10.88 14.81 12.1 13.59 12.97 12.71C14.11 11.49 14.81 10.26 15.6 8.43L16.74 8.43L16.74 17.88L12.28 17.88C12.28 16.82 12.71 16.21 13.41 15.16C14.38 13.59 15.25 12.19 15.69 10.35C14.72 12.01 13.5 13.85 12.36 15.25C10.88 17.09 9.21 18.05 7.11 18.05C4.58 18.05 3 16.56 3 13.94C3 10.61 6.68 9.39 10.18 8.25C13.68 7.11 15.95 6.59 15.95 5.19C15.95 4.4 14.9 4.05 13.32 4.05C10.18 4.05 6.68 5.89 4.4 7.46Z'], // o "a" do Affinity, em uma cor
    ver: ['M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12Z', 'M13.500 13.500 17 17', 'M9 6.500v5M6.500 9h5'],
    comparar: ['M10 2.500v15', 'M7 4.500H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2', 'M13 4.500h2a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2'],
    fechar: ['m5.500 5.500 9 9M14.500 5.500l-9 9'],
    compartilhar: ['M14.500 7.500a2.250 2.250 0 1 0 0-4.500 2.250 2.250 0 0 0 0 4.500Z', 'M5.500 12.250a2.250 2.250 0 1 0 0-4.500 2.250 2.250 0 0 0 0 4.500Z', 'M14.500 17a2.250 2.250 0 1 0 0-4.500 2.250 2.250 0 0 0 0 4.500Z', 'm7.500 8.900 5-2.500M7.500 11.100l5 2.500'],
    etiqueta: ['M3.500 5A1.500 1.500 0 0 1 5 3.500h4.600a1.500 1.500 0 0 1 1.060.440l5.400 5.400a1.500 1.500 0 0 1 0 2.120l-4.600 4.600a1.500 1.500 0 0 1-2.120 0l-5.400-5.400A1.500 1.500 0 0 1 3.500 9.600V5Z', 'M7 7h.01'],
    mais: ['M10 4.500v11M4.500 10h11'],
    salvar: ['M6 3.500h8A1.500 1.500 0 0 1 15.500 5v11.500L10 13l-5.500 3.500V5A1.500 1.500 0 0 1 6 3.500z', 'M10 6v4M8 8h4'],
    prompts: ['M4 5.500A2 2 0 0 1 6 3.500h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M7 7.500h6M7 10.500h6M7 13.500h3.500'],
    erro: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'M10 6.500v4', 'M10 13.300h.01'],
  };
  const icone = (nome) => {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    DESENHOS[nome].forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (nome === 'affinity') { p.setAttribute('fill', 'currentColor'); p.setAttribute('stroke', 'none'); } s.append(p); });
    return s;
  };
  const el = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos); return e; };
  const folha = new CSSStyleSheet();
  folha.replaceSync(`
    :host{--botao:#2F2F2F;--hover:#3B3B3B;--borda:#3B3B3B;--texto:#fff;--t2:#B3B3B3;--ok:#24C7C2;--erro:#FF6B6B;color:var(--texto)}
    :host([claro]){--botao:#ECECEC;--hover:#E0E0E0;--borda:#D9D9D9;--texto:#121212;--t2:#4D4D4D;--ok:#00736F;--erro:#C62828}
    *{box-sizing:border-box}
    .grupo{display:flex;flex-direction:column;gap:8px;width:100%}
    .redondo{width:32px;height:32px;padding:0;border-radius:50%;background:transparent}
    .nomenu{padding:0 0 4px;margin:0 0 4px;border-bottom:1px solid var(--borda)}
    .nomenu button{justify-content:flex-start;height:36px;padding:0 12px;border-radius:10px;background:transparent}
    .formatos{display:flex;flex-direction:column;gap:2px;padding:4px;min-width:212px}
    .formatos button,.jpeg{height:36px;padding:0 10px;border-radius:10px;background:transparent;font-size:14px;font-weight:600}
    .formatos>button{justify-content:space-between}
    .formatos button:hover{background:var(--hover)}
    .formatos small{color:var(--t2);font-size:12px;font-weight:500}
    .jpeg{display:flex;align-items:center;gap:4px}
    .jpeg span{flex:1}
    .formatos .jpeg button{width:auto;height:28px;padding:0 8px;border-radius:8px;background:var(--botao);box-shadow:inset 0 0 0 1px var(--borda);font-size:12px}
    .formatos .jpeg button:hover{background:var(--hover)}
    .formatos button[aria-current]{box-shadow:inset 0 0 0 1px #FF47FF}
    .dividido{display:flex}
    .grupo .dividido>:first-child{flex:1;border-radius:20px 0 0 20px}
    .grupo .dividido>:last-child{width:44px;padding:0;border-radius:0 20px 20px 0;background:#E93FE9;box-shadow:inset 1px 0 0 rgba(0,0,0,.25)}
    .grupo .dividido>:last-child:hover{background:#FF6BFF}
    .reduzir{display:flex;flex-direction:column;gap:2px;min-width:224px}
    .formatos .reduzir{min-width:0}
    .reduzir button,.menu .reduzir button{justify-content:space-between;height:36px;padding:0 10px;border-radius:10px;background:transparent;font-size:14px;font-weight:600}
    .reduzir button:hover{background:var(--hover)}
    .reduzir button[aria-current]{box-shadow:inset 0 0 0 1px #FF47FF}
    .reduzir .cima,.menu .reduzir .cima{justify-content:flex-start;padding:0 10px 0 4px}
    .reduzir b{padding:8px 10px 0;font-size:14px}
    .reduzir small{display:flex;color:var(--t2);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums}
    .reduzir small svg{width:14px;height:14px}
    .reduzir .de{min-height:20px;padding:0 10px 4px}
    .ajuste{display:grid;gap:8px;padding:6px 10px 8px}
    .ajuste[hidden]{display:none}
    .ajuste span{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
    .ajuste input{width:100%;height:20px;margin:0;accent-color:#FF47FF;cursor:pointer}
    .reduzir .ajuste button,.menu .reduzir .ajuste button{justify-content:center;background:var(--hover);font-variant-numeric:tabular-nums}
    .reduzir .ajuste .principal,.reduzir .ajuste .principal:hover,.menu .reduzir .ajuste .principal,.menu .reduzir .ajuste .principal:hover{background:#FF47FF}
    .mais{margin-inline-start:auto}
    .usar button{height:42px;padding:0 8px;font-weight:500}
    .nomenu button:hover{background:var(--hover)}
    button{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:40px;padding:0 16px;border:0;border-radius:20px;background:var(--botao);color:var(--texto);font:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:background .15s}
    button:hover{background:var(--hover)}
    button.principal{background:#FF47FF;color:#000}
    button.principal:hover{background:#FF6BFF}
    button:focus-visible{outline:2px solid #42C6FF;outline-offset:2px}
    button[disabled]{opacity:.6;cursor:default}
    button[hidden]{display:none}
    .aviso{position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;max-width:min(480px,90vw);padding:12px 16px;border:1px solid var(--borda);border-radius:16px;background:var(--botao);font-size:14px;line-height:1.4}
    .carregando{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;background:rgba(12,12,16,.55);backdrop-filter:blur(28px) saturate(1.3);color:#fff;font-family:system-ui,sans-serif;transition:opacity .25s}
    .carregando.sai{opacity:0;pointer-events:none}
    .carregando svg{position:relative;width:96px;height:96px;overflow:visible;filter:drop-shadow(0 0 22px rgba(255,71,255,.45))}
    .palco{position:relative;display:grid;place-items:center;width:200px;height:180px}
    .aura{position:absolute;width:180px;height:180px;border-radius:50%;background:conic-gradient(#FF47FF,#A78BFA,#42C6FF,#24C7C2,#FF47FF);filter:blur(42px);opacity:.45;animation:girar 5s linear infinite}
    .carregando path{transform-box:fill-box;transform-origin:center}
    path.grande{animation:brilho 1.8s ease-in-out infinite}
    path.grande:nth-of-type(2){animation-delay:.35s}path.grande:nth-of-type(3){animation-delay:.7s}
    .po{animation:subir 3.8s ease-out infinite}
    /* Só aparece se demorar: uma chegada rápida não pisca. */
    .pequena{inset:auto;gap:4px;border-radius:18px;pointer-events:none;animation:surgir .2s .12s backwards}
    .pequena .palco{width:110px;height:100px;transform:scale(.62)}
    .pequena p{font-size:14px;padding:0 16px;text-align:center}
    .mini{overflow:visible}
    .mini path{transform-box:fill-box;transform-origin:center}
    @keyframes surgir{from{opacity:0}}
    @keyframes girar{to{transform:rotate(1turn)}}
    @keyframes subir{0%{transform:translateY(10px) scale(.2);opacity:0}30%{opacity:1}100%{transform:translateY(-110px) scale(1) rotate(90deg);opacity:0}}
    .carregando p{margin:0;min-height:24px;font-size:16px;font-weight:600}
    @keyframes brilho{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.62) rotate(45deg);opacity:.55}}
    @media (prefers-reduced-motion:reduce){.carregando path,.mini path,.aura{animation:none}.po{opacity:0}}
    .aviso.topo{bottom:auto;top:24px}
    .bandeja{position:fixed;z-index:2147483646;left:50%;top:16px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;max-width:min(460px,92vw);padding:8px;border:1px solid var(--borda);border-radius:16px;background:var(--botao);font-size:14px;line-height:1.4}
    .bandeja img{flex:none;width:44px;height:44px;border-radius:10px;object-fit:cover}
    .bandeja b{display:block}.bandeja small{color:var(--t2);font-size:13px}
    .bandeja button{flex:none}
    .aviso b{display:block;font-weight:700}.aviso span span{color:var(--t2)}
    .aviso .ok{color:var(--ok)}.aviso .erro{color:var(--erro)}
    .aviso svg{flex:none}
    .aviso .acao{flex:none;width:auto;height:44px;margin-inline-start:auto;background:var(--hover)}
    .menu{position:fixed;z-index:2147483647;min-width:200px;max-height:calc(100vh - 16px);overflow-y:auto;scrollbar-width:thin;padding:6px;border:1px solid var(--borda);border-radius:16px;background:var(--botao)}
    .menu button{justify-content:flex-start;border-radius:8px;background:transparent;font-weight:500}
    .menu button:hover{background:var(--hover)}
    .aviso.topo b{font-size:18px}
    .menu .etiquetas{display:flex;flex-wrap:wrap;gap:6px;max-width:264px;max-height:180px;padding:8px 6px 4px;margin-top:6px;border-top:1px solid var(--borda);overflow-y:auto}
    .menu .etiquetas button{width:auto;height:30px;max-width:100%;padding:0 10px;border:1px solid var(--borda);border-radius:10px;font-size:13px}
    .menu .etiquetas span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .menu .etiquetas i{flex:none;width:10px;height:10px;border:2px solid var(--cor);border-radius:50%}
    .menu .etiquetas [aria-checked=true]{border-color:var(--cor);background:var(--hover)}
    .menu .etiquetas [aria-checked=true] i{background:var(--cor)}
    .menu .etiquetas svg{width:16px;height:16px}
    .fileira{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px}
    .lista{display:flex;flex:1 1 260px;gap:8px;min-width:0;padding:3px;margin:-3px;overflow-x:auto;scrollbar-width:none;position:relative}
    .ficha{flex:none;width:auto;height:32px;max-width:100%;padding:0 12px;border:1px solid var(--borda);border-radius:10px;font-size:13px;white-space:nowrap}
    .ficha.so{padding:0 7px}
    .perfil{display:block;overflow:hidden;text-overflow:ellipsis}
    .perfil.longo{flex:0 1 auto;min-width:min(140px,100%)}
    .ficha[aria-pressed=true]{border-color:#FF47FF;box-shadow:0 0 0 1px #FF47FF}
    .ficha svg{width:18px;height:18px}
    .alterado{flex:none;font-size:12px;color:var(--t2)}
    /* Toque: alvos de 48 px, folha de baixo no lugar do menu e avisos longe da barra do site. */
    .toque .ficha{height:40px;border-radius:12px;font-size:14px;position:relative}
    .toque .ficha::after{content:'';position:absolute;inset:-4px 0}
    .toque .ficha.so{padding:0 10px}
    .fileira.toque{margin:0}
    .toque .lista{flex:1 1 0}
    .toque .resto{order:1;display:flex;flex:1 1 100%;gap:8px;align-items:center}
    .usar.toque button{height:48px;padding:0 12px;font-size:16px}
    .grupo.toque button{height:48px;border-radius:24px;font-size:16px}
    .redondo.toque{width:48px;height:48px;margin:-8px 0}
    .aviso.toque{bottom:calc(96px + env(safe-area-inset-bottom));width:max-content;max-width:min(480px,calc(100vw - 32px))}
    .aviso.toque.topo{bottom:auto;top:16px}
    .veu{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.55);animation:surgir .2s}
    .folha{position:fixed;z-index:2147483647;left:0;right:0;bottom:0;max-width:560px;max-height:min(80vh,80dvh);margin:0 auto;padding:8px 12px calc(16px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:var(--botao);overflow-y:auto;overscroll-behavior:contain;animation:entrar .28s cubic-bezier(.32,.72,0,1)}
    .folha h2{margin:0;padding:12px 8px;font-size:18px;font-weight:700}
    .folha .puxador{width:40px;height:4px;margin:4px auto;border-radius:2px;background:var(--borda)}
    .folha button{height:52px;padding:0 12px;border-radius:12px;font-size:16px;justify-content:flex-start;background:transparent}
    .folha .formatos button,.folha .jpeg{height:52px;font-size:16px}
    .folha .formatos .jpeg button{height:44px;padding:0 14px;font-size:14px;border-radius:12px}
    .folha .formatos small{font-size:14px}
    .folha .reduzir button{height:52px;padding:0 12px;font-size:16px}
    .folha .reduzir small{font-size:14px}
    .folha .reduzir b{padding:0 12px;font-size:16px}
    .folha .reduzir .cima{padding:0 12px 0 4px}
    .folha .reduzir .de{padding:0 12px 4px}
    .folha .ajuste{gap:12px;padding:8px 12px}
    .folha .ajuste span{font-size:16px}
    .folha .ajuste input{height:48px}
    .folha .etiquetas{display:flex;flex-wrap:wrap;gap:8px;padding:8px}
    .folha .etiquetas button{width:auto;height:44px;max-width:100%;padding:0 14px;border:1px solid var(--borda);font-size:15px}
    .folha .etiquetas span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .folha .etiquetas i{flex:none;width:12px;height:12px;border:2px solid var(--cor);border-radius:50%}
    .folha .etiquetas [aria-checked=true]{border-color:var(--cor);background:var(--hover)}
    .folha .etiquetas [aria-checked=true] i{background:var(--cor)}
    @keyframes entrar{from{transform:translateY(100%)}}
    @media (hover:none){button:hover{background:var(--botao)}button.principal:hover{background:#FF47FF}.formatos button:hover,.nomenu button:hover,.menu button:hover,.folha button:hover,.reduzir button:hover{background:transparent}.grupo .dividido>:last-child:hover{background:#E93FE9}.reduzir .ajuste button:hover{background:var(--hover)}button:active{filter:brightness(1.25)}}
    @media (prefers-reduced-motion:reduce){*{transition:none!important}.veu,.folha{animation:none}}`);
  const siteClaro = () => {
    if (!document.body) return false;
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

  // ---------- Carregamento: aparece sempre que algo ainda está chegando ----------
  // O desenho é o mesmo das telas do app: o Rust troca a linha abaixo pelo conteúdo de ui/estrelas.js.
  /* ESTRELAS */
  /* BLOCOS */
  /* OPCOES */
  /** Camada com as estrelas e as frases. `sair` apaga com suavidade. */
  const carga = (classe = '') => {
    const [h, r] = caixa();
    h.dataset.mpCarregando = classe;
    const p = el('p', '');
    p.setAttribute('role', 'status');
    const fundo = el('div', 'carregando ' + classe, el('div', 'palco', el('div', 'aura'), estrelas()), p);
    r.append(fundo);
    let n = 0;
    const frase = () => {
      const l = t('carregando').split('|');
      if (!l[0]) return;
      // A primeira é sempre a que explica; as outras vêm em ordem sorteada.
      p.textContent = n++ ? l[1 + Math.floor(Math.random() * (l.length - 1))] : l[0];
      p.animate?.([{ opacity: 0 }, { opacity: 1 }], 300);
    };
    frase();
    const relogio = setInterval(frase, 2200);
    return { h, fundo, sair: () => { clearInterval(relogio); fundo.classList.add('sai'); setTimeout(() => h.remove(), 260); } };
  };

  // Na abertura, ao recarregar e ao entrar no Playground: até o site, a última configuração e os botões estarem prontos.
  let carregando = null;
  const noPlayground = () => /^\/ai-playground(\/|$)/.test(location.pathname);
  const esconderCarregando = () => { carregando?.sair(); carregando = null; };
  const mostrarCarregando = () => {
    if (carregando || !noPlayground() || !document.documentElement) return;
    const c = carga();
    // Um clique dispensa. E nunca prende a pessoa: some em 10 segundos, ou em 30 se a página ainda estiver chegando.
    c.fundo.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); esconderCarregando(); });
    const inicio = performance.now();
    const rever = () => {
      if (carregando !== c) return;
      if (document.readyState === 'complete' || performance.now() - inicio > 30000) esconderCarregando(); else setTimeout(rever, 1000);
    };
    setTimeout(rever, 10000);
    document.documentElement.append(c.h);
    carregando = c;
  };
  addEventListener('beforeunload', mostrarCarregando);
  addEventListener('pageshow', (e) => { if (e.persisted) esconderCarregando(); });

  // No painel da foto: enquanto os botões do site e do app não chegam. Alguns arquivos não têm botões: some em 4 segundos.
  let cargaFoto = null;
  const semCarga = new WeakSet();
  const verCargaFoto = () => {
    const raiz = q('file-preview-root');
    if (!raiz || semCarga.has(raiz) || ['generation-download', 'phone-bar-actions', 'button-holder'].some(q)) { cargaFoto?.sair(); cargaFoto = null; return; }
    if (!cargaFoto) {
      cargaFoto = carga('pequena');
      document.body.append(cargaFoto.h);
      setTimeout(() => { semCarga.add(raiz); verCargaFoto(); }, 4000);
    }
    const r = (q('content-wrapper') || raiz).getBoundingClientRect();
    for (const [k, v] of [['left', r.x], ['top', r.y], ['width', r.width], ['height', r.height]]) cargaFoto.fundo.style[k] = v + 'px';
  };

  // ---------- Avisos ----------
  let avisoAtual = null;
  const mostrar = (conteudo, classe, ms) => {
    avisoAtual?.remove();
    const [h, r] = caixa();
    const a = el('div', 'aviso ' + (celular ? 'toque ' : '') + classe, ...conteudo);
    a.setAttribute('role', 'status');
    r.append(a);
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    (document.fullscreenElement || document.body).append(h);
    avisoAtual = h;
    if (ms) setTimeout(() => h.remove(), ms);
  };
  const aviso = (chave, tipo = 'ok', v = {}) => {
    const i = el('span', tipo, tipo === 'espera' ? estrelas(true) : icone(tipo === 'erro' ? 'erro' : 'ok'));
    const detalhe = t(chave + 'Detalhe', v) || v.medida;
    mostrar([i, el('span', '', el('b', '', t(chave, v)), ...(detalhe ? [el('span', '', detalhe)] : []))], '', tipo === 'espera' ? 0 : 4500);
  };
  const erro = (e) => { const c = 'erro_' + (typeof e === 'string' ? e : 'interno'); aviso(t(c) ? c : 'erro_interno', 'erro'); };

  // ---------- Ações ----------
  let ocupado = false;
  /** `reducao`: quanto a imagem diminui, em %. Sem ela, sai como veio. */
  const agir = async (a, acao, formato = null, reducao = null) => {
    fecharMenu();
    if (!a) { aviso('semOriginal', 'erro'); return; }
    if (ehVideo(a)) { if (acao === 'baixar') baixarVideo(a); else aviso('soImagem', 'erro'); return; }
    if (ocupado) return;
    ocupado = true;
    try {
      aviso(acao === 'copiar' && !reducao ? 'copiando' : 'buscando', 'espera');
      await garantir(a);
      if (acao === 'copiar') {
        if (reducao) aviso('reduzindo', 'espera');
        const m = await invocar('copiar', { url: a.url, reducao, previa: a.mini || null });
        if (reducao) aviso('copiadoReduzido', 'ok', { medida: t('copiadoDetalhe', m) }); else aviso('copiado', 'ok', m);
      } else if (acao === 'ver') {
        avisoAtual?.remove();
        await invocar('visor_abrir', { urls: [a.url] });
      } else if (acao === 'comparar') {
        const outra = escolhida;
        await garantir(outra);
        avisoAtual?.remove();
        await invocar('visor_abrir', { urls: [outra.url, a.url] });
        largarEscolhida();
      } else if (acao === 'compartilhar') {
        avisoAtual?.remove();
        await invocar('compartilhar', { url: a.url });
      } else if (acao === 'affinity') {
        avisoAtual?.remove();
        await invocar('affinity_abrir', { url: a.url });
      } else {
        avisoAtual?.remove();
        // Sem formato, vale o das Configurações. A resposta diz se algo mudou na conversão.
        const fim = await invocar('baixar', { url: a.url, formato, reducao });
        if (fim) aviso(fim, 'ok', reducao ? { medida: medida(a, reducao) + ' px' } : {}); else avisoAtual?.remove();
      }
    } catch (e) { erro(e); } finally { ocupado = false; }
  };

  /** O vídeo original vai direto para Downloads. Se ele não chegar, o próximo clique fica com o download do site. */
  const peloSite = new Set();
  const baixarVideo = async (a) => {
    if (ocupado) return;
    ocupado = true;
    try {
      aviso('buscandoVideo', 'espera');
      const fim = /\.\w+$/.exec(semParametros(a.url))[0].toLowerCase(), limpo = a.nome.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').trim() || 'PicsArt';
      const nome = limpo.toLowerCase().endsWith(fim) ? limpo : limpo + fim;
      if (celular) await invocar('video_baixar', { url: a.url, nome });
      else {
        const r = await fetchDoSite.call(window, a.url, { credentials: 'omit', redirect: 'error' });
        if (!r.ok) throw 0;
        const l = el('a');
        l.href = URL.createObjectURL(await r.blob());
        l.download = nome;
        l.click();
        setTimeout(() => URL.revokeObjectURL(l.href), 60000);
      }
      aviso(celular ? 'videoBaixando' : 'videoSalvo');
    } catch { peloSite.add(a.url); aviso('erroVideo', 'erro'); } finally { ocupado = false; }
  };

  // Comparar: a primeira foto espera numa bandeja até a pessoa escolher a segunda.
  let escolhida = null, bandeja = null;
  const largarEscolhida = () => { bandeja?.remove(); bandeja = escolhida = null; };
  const falta = (a) => !escolhida || escolhida.url === a.url;
  const comparar = (a, img) => {
    if (!falta(a)) { agir(a, 'comparar'); return; }
    largarEscolhida();
    escolhida = a;
    garantir(a).catch(() => {});
    const [h, r] = caixa();
    const x = el('button', 'redondo', icone('fechar'));
    x.type = 'button'; x.title = x.ariaLabel = t('desistir');
    x.addEventListener('click', (e) => { if (e.isTrusted) largarEscolhida(); });
    const mini = el('img'); mini.src = img.currentSrc || img.src; mini.alt = '';
    const b = el('div', 'bandeja', mini, el('span', '', el('b', '', t('escolhaOutra')), el('small', '', t('escolhaOutraDica'))), x);
    b.setAttribute('role', 'status');
    r.append(b);
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    document.body.append(h);
    bandeja = h;
  };

  // ---------- Medida menor ----------
  // Três reduções prontas e um controle para as outras. A imagem só é reduzida depois do clique, sempre a partir do original.
  const REDUCOES = [10, 25, 50];
  let ultimaReducao = 0;
  /** Largura e altura depois de reduzir. É a mesma conta de `reducao.rs`. Vazio enquanto o original não chega. */
  const medida = (a, menos = 0) => {
    const m = medidas.get(a.url), lado = (n) => Math.max(1, Math.round((n * (100 - menos)) / 100));
    return m ? `${lado(m.largura)} × ${lado(m.altura)}` : '';
  };
  /** Lista de medidas. `voltar`: quando ela entra no lugar de outro menu. */
  const listaDeMedidas = (a, acao, { formato = null, antes, voltar, semTitulo = false }) => {
    const nome = t(acao + 'Reduzido');
    const botao = (classe, papel, clique, ...dentro) => {
      const b = el('button', classe, ...dentro);
      b.type = 'button';
      if (papel) b.setAttribute('role', papel);
      // O segundo clique de um duplo não escolhe a medida que apareceu debaixo do mouse.
      b.addEventListener('click', (e) => { e.stopPropagation(); if (e.isTrusted && e.detail < 2) clique(); });
      return b;
    };
    const fazer = (menos) => { ultimaReducao = menos; antes(); agir(a, acao, formato, menos); };
    const marcar = (b) => { b.setAttribute('aria-current', 'true'); b.title = t('ultimaReducao'); return b; };
    const linhas = REDUCOES.map((n) => {
      const mede = el('small', '', estrelas(true)), b = botao('', 'menuitem', () => fazer(n), el('span', '', t('menor', { n })), mede);
      return { n, mede, b: n === ultimaReducao ? marcar(b) : b };
    });
    // Outro tamanho: a medida final acompanha o controle.
    const livre = !!ultimaReducao && !REDUCOES.includes(ultimaReducao);
    const trilho = el('input'), quanto = el('span'), confirmar = botao(acao === 'copiar' ? 'principal' : '', '', () => fazer(Number(trilho.value)));
    Object.assign(trilho, { type: 'range', min: 5, max: 90, step: 5, value: livre ? ultimaReducao : 40, ariaLabel: t('quantoReduzir') });
    const ajuste = el('div', 'ajuste', quanto, trilho, confirmar);
    ajuste.hidden = true;
    const outro = botao('', 'menuitem', () => { outro.hidden = true; ajuste.hidden = false; trilho.focus(); }, t('outroTamanho'), icone('adiante'));
    if (livre) marcar(outro);
    const de = el('small', 'de', estrelas(true));
    const mover = () => {
      const fim = medida(a, trilho.value);
      quanto.textContent = t('menor', { n: trilho.value });
      confirmar.textContent = fim ? t(acao + 'Medida', { medida: fim }) : nome;
      trilho.ariaValueText = quanto.textContent + (fim ? `, ${fim} px` : '');
    };
    trilho.addEventListener('input', mover);
    const mostrarMedidas = () => {
      de.textContent = medidas.has(a.url) ? t('originalMede', medidas.get(a.url)) : '';
      for (const x of linhas) x.mede.textContent = medida(a, x.n);
      mover();
    };
    mover();
    if (medidas.has(a.url)) mostrarMedidas(); else garantir(a).catch(erro).finally(mostrarMedidas);
    const lista = el('div', 'reduzir',
      ...(voltar ? [botao('cima', '', voltar, icone('atras'), nome)] : semTitulo ? [] : [el('b', '', nome)]),
      de, ...linhas.map((x) => x.b), outro, ajuste);
    lista.setAttribute('role', 'group');
    lista.setAttribute('aria-label', nome);
    return lista;
  };
  /** Troca o conteúdo de um menu pelas medidas, com a volta. */
  const entrarNasMedidas = (menuAberto, a, acao, opcoes) => {
    const antigos = [...menuAberto.childNodes], lista = listaDeMedidas(a, acao, { ...opcoes, voltar: () => { menuAberto.replaceChildren(...antigos); antigos.find((x) => x.localName === 'button')?.focus(); } });
    menuAberto.replaceChildren(lista);
    lista.querySelector('[role=menuitem]').focus();
  };
  /** Pelo botão direito, o reduzido sai no mesmo formato do Baixar ao lado dele. */
  const nomeReduzido = (acao) => t(acao + 'Reduzido') + (acao === 'baixar' && NOMES[preferido] ? ` (${NOMES[preferido]})` : '');

  const acaoDaFoto = (nome, a, img) => (nome === 'comparar' ? comparar(a, img) : agir(a, nome));
  const nomeDaAcao = (nome, a) => (nome === 'baixar' ? tituloBaixar() : nome === 'comparar' && !falta(a) ? t('compararCom') : t(nome));

  // ---------- Botões no painel da imagem ----------
  let preferido = 'original', ultimo = '';
  const NOMES = { png: 'PNG', 'jpeg-baixa': 'JPEG', 'jpeg-media': 'JPEG', 'jpeg-alta': 'JPEG', webp: 'WebP', pdf: 'PDF', jxl: 'JPEG XL' };
  const tituloBaixar = () => (NOMES[preferido] ? t('baixarEm', { f: NOMES[preferido] }) : t('baixar'));
  const q = (id) => document.querySelector(`[data-testid="${CSS.escape(id)}"]`);
  const visivel = (i) => { const r = i.getBoundingClientRect(); return r.width * r.height; };
  const videoDoPainel = () => (q('generation-download') && q('image-holder')?.querySelector('video')) || null;
  const imagemDoPainel = () => {
    if (videoDoPainel()) return null;
    const maior = (n) => [...n.querySelectorAll('img')].filter((x) => visivel(x) > 40000).sort((a, b) => visivel(b) - visivel(a))[0];
    let n = document.querySelector('[data-testid="generation-download"]');
    // O site põe a mesma foto desfocada ao fundo: a que vale é a do lugar da foto.
    const lugar = n && document.querySelector('[data-testid="image-holder"]');
    if (lugar && maior(lugar)) return maior(lugar);
    for (let k = 0; n && n !== document.body && k < 20; k++, n = n.parentElement) {
      // A maior imagem do painel é a aberta. Se ela não for conhecida, não troca por outra.
      const img = maior(n);
      if (img) return img;
      if (n.matches('[data-testid=file-preview-root],[data-testid=panel-phone-page]')) return null; // daqui para fora é a grade
    }
    return null;
  };

  // O site tem duas versões deste painel ("rail" e "current") e pode mostrar qualquer uma.
  // Janela baixa: os textos vão para uma faixa embaixo da foto. Com altura de sobra, ficam na coluna do site.
  // Só estilo: nada sai do lugar no React. Vídeo e áudio ficam como o site fez.
  const RAIL = '[data-testid=file-preview-root][data-panel-preview]:not([data-is-mobile])';
  const FOTO = ':not(:has([data-testid=image-holder] :is(video,audio)))';
  const VIDEO = ':is([data-testid=file-preview-root],[data-testid=panel-phone-page]):has([data-testid=image-holder] video) button[data-testid=generation-download]';
  const BAIXA = '@media(min-width:768px) and (max-height:859px)';
  const ANIMAR = '[data-testid=generation-action-video]:not([aria-haspopup])';
  const FAIXA = 'height:var(--mp);box-sizing:border-box;overflow:auto;scrollbar-width:thin;';
  const arranjo = new CSSStyleSheet();
  arranjo.replaceSync(`
    /* O Animate fica dentro do menu Usar (ver completarMenus). */
    [data-testid=file-preview-root]:has([data-testid=generation-use-menu]) :is(div:has(>button:only-child${ANIMAR}),button${ANIMAR}){display:none}
    /* Destaque só no Copiar original: os botões do site ficam em cinza. Os itens dos menus ficam como o site fez. */
    [data-testid=file-preview-root] button[data-testid^=generation-action-]:not([data-testid$=-popover] *,[data-testid$=-menu] *){background:#2f2f2f!important;color:#fff!important}
    [data-testid=file-preview-root] button[data-testid^=generation-action-]:not([data-testid$=-popover] *,[data-testid$=-menu] *):hover{background:#3b3b3b!important}
    [data-testid=file-preview-root] button[data-testid^=generation-action-]:not([data-testid$=-popover] *,[data-testid$=-menu] *) *{color:inherit!important}
    /* Vídeo não se copia: quem ganha o destaque é o Download. */
    ${VIDEO}{background:#FF47FF!important;color:#000!important}
    ${VIDEO}:hover{background:#FF6BFF!important}
    ${VIDEO} *{color:inherit!important}
    @media(min-width:768px) and (min-height:640px){${RAIL}>aside{overflow:visible}}
    ${BAIXA}{
      ${RAIL}${FOTO}:has(>aside [data-testid=heading-wrapper]){--mp:clamp(88px,20vh,152px);display:flex;
        &>aside{position:static;z-index:2;align-self:flex-start;margin:12px 12px 0 auto;overflow:visible;gap:12px;padding-bottom:16px}
        &>aside>div:has([data-testid=heading-wrapper]){position:absolute;left:16px;right:16px;bottom:12px;${FAIXA}margin:0;padding:16px 20px;border-radius:18px;background:#1c1c1c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
        &>aside>div:has([data-testid=heading-wrapper])>div{flex-direction:row;align-items:flex-start;gap:24px}
        &>aside>div:has([data-testid=heading-wrapper])>div>*{flex:1 1 0;min-width:0}
        &>aside>div:has([data-testid=heading-wrapper])>div>section:has([data-testid=prompt-copy]){flex-grow:1.6;padding:0;background:none}
        & :is([data-testid=prompt-copy],[data-mp-salvar]){margin-top:8px}
        & [data-testid=image-holder]{bottom:calc(var(--mp) + 24px)}
        & [data-testid=generation-use-menu-popover]{top:100%;bottom:auto;margin:8px 0 0;max-height:calc(100vh - 304px)}
        &:has([data-mp-affinity]) [data-testid=generation-use-menu-popover]{max-height:calc(100vh - 352px)}
      }
      [data-testid=file-preview-root]:not([data-panel-preview])${FOTO}:has(>[data-testid=content-wrapper] [data-testid=generation-download]){--mp:clamp(88px,20vh,152px);box-sizing:border-box;padding-bottom:calc(var(--mp) + 12px);
        &::before{content:'';position:absolute;left:16px;right:16px;bottom:12px;height:var(--mp);border-radius:18px;background:rgba(128,128,128,.12)}
        &>[data-testid=content-wrapper]{padding-top:16px}
        & [data-testid=heading-wrapper]{position:absolute;left:36px;bottom:12px;width:calc(28% - 20px);${FAIXA}padding:16px 0;background:none}
        &>[data-testid=content-wrapper]>div:has([data-testid=generation-download])>div:first-child:not(:has([data-testid=generation-download])){position:absolute;left:calc(28% + 40px);right:36px;bottom:12px;${FAIXA}padding:16px 0;flex-direction:row;gap:24px}
        &>[data-testid=content-wrapper]>div:has([data-testid=generation-download])>div:first-child:not(:has([data-testid=generation-download]))>*{flex:1 1 0;min-width:0}
      }
    }
    @media(min-width:768px) and (max-height:560px){
      ${RAIL}${FOTO}:has(>aside [data-testid=heading-wrapper]){
        &>aside{margin-top:8px;gap:8px;padding-top:8px;padding-bottom:8px}
      }
    }`);

  // Publicidade do próprio PicsArt. O aviso de cookies fica: é uma escolha da pessoa.
  arranjo.insertRule('[data-testid=generation-download-popover]:has([data-mp-formatos]) :not([data-mp-formatos]):not(:has([data-mp-formatos])){display:none!important}');
  // O site trava a caixa de geração em 960 px e cinco linhas. Em janela grande ela cresce junto.
  // Com a altura arrastada pela pessoa o site tira o limite dele, e esta regra deixa de valer.
  arranjo.insertRule('@media(min-width:640px){[data-testid=prompt-panel-shell]{max-width:clamp(960px,62%,1800px)!important}}');
  arranjo.insertRule('[data-testid=prompt-editor][class*="max-h-[160px]"]{height:auto!important;max-height:max(160px,22vh)!important}');
  const semAnuncios = new CSSStyleSheet();
  semAnuncios.replaceSync(`
    [data-testid=banner-content]:has([data-testid^=promo-top-banner]),#pnWrapper,[data-testid=special-offer-popup],#app-promo-banner,[data-testid=app-promo-banner-test],[data-testid=app-smart-banner-test],
    [data-testid=desktop-app-promo],[data-testid=extension-promo],[data-testid^=desktop-app-promo-],[data-testid^=extension-promo-]{display:none!important}`);
  // Modo foco: some com o menu e o painel do agente só no desenho. Eles continuam na página, com o estado que o site deu.
  // O agente aberto depois, a pedido da pessoa, aparece.
  let foco = false;
  const semMenus = new CSSStyleSheet();
  semMenus.replaceSync(`@media(min-width:640px){
    [data-testid=workspace-content]>div:has([data-testid=boards-sidebar-hide-button]),[data-testid=agent-panel][data-mp-fora]{display:none!important}
    [data-testid=workspace-content]>[aria-hidden=true][style*=width]{width:0!important}}`);
  const tirarAgente = () => q('agent-panel')?.setAttribute('data-mp-fora', '');
  const definirFoco = (ligado) => {
    if (ligado && !foco) tirarAgente();
    foco = ligado;
    if (!foco) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== semMenus);
    vestir();
  };
  const vestir = () => {
    if (foco && fase !== 'pronto') tirarAgente(); // o que o próprio site abriu ao carregar
    const faltam = [arranjo, semAnuncios, ...(foco ? [semMenus] : [])].filter((x) => !document.adoptedStyleSheets.includes(x));
    if (faltam.length) document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...faltam];
  };

  // Aplicar no Affinity: o botão só aparece com uma forma pronta para receber a imagem.
  // Pergunta enquanto a pessoa usa esta janela, ou quando o mouse volta para ela: nunca com ela só trabalhando no Affinity.
  let botaoAffinity = null, forma = 'nada', perguntando = false;
  const mostrarAffinity = () => {
    if (!botaoAffinity) return;
    botaoAffinity.hidden = forma === 'nada' || !originalDe(imagemDoPainel());
    grupo?.toggleAttribute('data-mp-affinity', !botaoAffinity.hidden); // o menu do Use photo conta com a altura dele
    botaoAffinity.lastChild.textContent = t(forma === 'trocar' ? 'alterarForma' : 'aplicarAffinity');
  };
  const verAffinity = async () => {
    if (celular || perguntando || document.hidden || !grupo?.isConnected) return;
    perguntando = true;
    try { forma = await invocar('affinity_ver'); } catch { forma = 'nada'; } finally { perguntando = false; }
    mostrarAffinity();
  };
  setInterval(() => { if (document.hasFocus()) verAffinity(); }, 3000);
  addEventListener('focus', verAffinity);
  document.addEventListener('mouseenter', (e) => { if (e.target === document) verAffinity(); }, true);

  let grupo = null, preparada = '', botaoCopiar = null, botaoReduzir = null;
  const botaoDe = (nome, chave, alvo, classe = '') => {
    const b = el('button', classe, icone(nome), t(chave));
    b.type = 'button';
    b.addEventListener('click', (e) => { e.stopPropagation(); fecharDoSite(); if (b !== botaoReduzir) fecharMenu(); if (e.isTrusted) alvo(); });
    return b;
  };
  /** O site fecha os menus dele com um clique fora, e os nossos botões não deixam esse clique passar. */
  const fecharDoSite = () => {
    if (q('generation-download-popover')) (seta() || q('generation-download'))?.click();
    if (q('generation-use-menu-popover')) q('generation-use-menu')?.click();
  };
  /** A seta do Copiar: as medidas menores, logo abaixo dela. */
  const abrirReduzir = () => {
    const a = originalDe(imagemDoPainel());
    if (!a) { aviso('semOriginal', 'erro'); return; }
    if (celular) { abrirFolha(t('copiarReduzido'), () => [listaDeMedidas(a, 'copiar', { antes: fecharFolhaNossa, semTitulo: true })]); return; }
    if (botaoReduzir.ariaExpanded === 'true') { fecharMenu(); return; }
    const c = botaoReduzir.getBoundingClientRect();
    flutuar(c.right, c.bottom + 6, true, listaDeMedidas(a, 'copiar', { antes: fecharMenu }));
    botaoReduzir.ariaExpanded = 'true';
  };
  const montar = () => {
    vestir();
    const ancora = q('generation-download');
    const video = videoDoPainel();
    if (!ancora || video) {
      grupo?.remove(); grupo = null; preparada = '';
      if (video) { if (ancora.title !== t('baixar')) ancora.title = t('baixar'); montarSalvar(); }
      return;
    }
    if (!grupo?.isConnected) {
      // Entra na mesma coluna dos botões do site.
      let linha = q('action-footer-row') || q('phone-bar-actions') || ancora;
      for (let k = 0; k < 6 && linha.parentElement; k++) {
        const e = getComputedStyle(linha.parentElement);
        if (e.display.includes('flex') && e.flexDirection.startsWith('column')) break;
        linha = linha.parentElement;
      }
      const [h, r] = caixa();
      botaoAffinity = botaoDe('affinity', 'aplicarAffinity', () => agir(originalDe(imagemDoPainel()), 'affinity'));
      botaoCopiar = botaoDe('copiar', 'copiar', () => agir(originalDe(imagemDoPainel()), 'copiar'), 'principal');
      botaoReduzir = botaoDe('abaixo', 'copiarReduzido', abrirReduzir, 'principal');
      botaoReduzir.lastChild.remove();
      botaoReduzir.title = botaoReduzir.ariaLabel = t('copiarReduzido');
      botaoReduzir.ariaHasPopup = 'menu';
      botaoReduzir.ariaExpanded = 'false';
      r.append(el('div', celular ? 'grupo toque' : 'grupo', el('div', 'dividido', botaoCopiar, botaoReduzir), ...(celular ? [] : [botaoAffinity])));
      mostrarAffinity();
      h.style.width = '100%';
      if (q('phone-bar-actions')) linha.before(h); else linha.parentElement.prepend(h);
      grupo = h;
      verAffinity();
    }
    grupo.toggleAttribute('claro', siteClaro());
    mostrarAffinity();
    montarSalvar();
    // Deixa o original pronto em segundo plano: o Windows exige isso para arrastar.
    const a = originalDe(imagemDoPainel()), inteira = !!a && semConversao(a);
    if (botaoReduzir.hidden !== inteira) { botaoReduzir.hidden = inteira; botaoReduzir.parentElement.classList.toggle('dividido', !inteira); }
    if (a && a.url !== preparada) { preparada = a.url; garantir(a).catch(() => {}); }
    atualizarArrasto();
  };
  // Salvar prompt e modelo: um botão ao lado do "Copy prompt" do site. Abre a edição no painel lateral, já preenchida.
  let botaoSalvar = null;
  const salvarDaFoto = () => {
    const video = videoDoPainel(), ficha = originalDe(video || imagemDoPainel())?.ficha;
    const texto = ficha?.texto || q('prompt-copy')?.closest('section,div:has(p)')?.querySelector('p')?.textContent || '';
    const nome = q('panel-model-row')?.innerText.trim().split('\n')[0] || dados.perfis.find((p) => p.modelo === ficha?.modelo)?.modelo_nome || '';
    // Só as opções que o app sabe repor: referências e códigos internos do site ficam de fora.
    const opcoes = Object.entries(ficha?.opcoes || {}).filter(([k, v]) => k !== 'count' && t('op_' + k) && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v && v.length <= 100 && !v.includes('://'))));
    const config = ficha ? { modo: video ? 'video' : 'image', modelo: ficha.modelo, modelo_nome: nome, opcoes: Object.fromEntries(opcoes), quantidade: 1 } : null;
    invocar('foto_salvar', { texto, config }).catch(erro);
  };
  const montarSalvar = () => {
    let alvo = (videoDoPainel() || imagemDoPainel()) && q('prompt-copy');
    if (!alvo) { botaoSalvar?.remove(); botaoSalvar = null; return; }
    if (botaoSalvar?.isConnected) return;
    while (alvo.parentElement.childElementCount === 1) alvo = alvo.parentElement;
    const [h, r] = caixa();
    const b = botaoDe('salvar', 'salvarDaFoto', salvarDaFoto, celular ? 'redondo toque' : 'redondo');
    b.title = b.ariaLabel = b.lastChild.textContent;
    b.lastChild.remove();
    r.append(b);
    h.setAttribute('data-mp-salvar', '');
    h.style.marginInlineStart = 'auto';
    alvo.before(h);
    botaoSalvar = h;
  };
  const atualizarArrasto = () => {
    const img = imagemDoPainel();
    const a = originalDe(img);
    // Enquanto o original chega, o ícone do Copiar vira as estrelas. O botão já funciona: o clique espera a imagem.
    const vindo = !!a && !prontos.has(a.url) && buscas.has(a.url);
    if (botaoCopiar && botaoCopiar.ariaBusy !== String(vindo)) {
      botaoCopiar.ariaBusy = String(vindo);
      botaoCopiar.title = vindo ? t('preparando') : '';
      botaoCopiar.querySelector('svg').replaceWith(vindo ? estrelas(true) : icone('copiar'));
    }
    if (!img || !a || celular) return; // no celular não há arrastar: o Compartilhar faz esse papel
    const texto = prontos.has(a.url) ? t('arraste') : buscas.has(a.url) ? t('preparando') : '';
    if (img.title !== texto) img.title = texto;
    if (!img.draggable) img.draggable = true;
    const b = q('generation-download-options') && q('generation-download');
    if (b && b.title !== tituloBaixar()) b.title = tituloBaixar();
  };

  // Um Download só: o botão do site baixa no formato preferido, e a seta mostra todos, sempre a partir do original.
  const seta = () => q('generation-download-options');
  /** A foto aberta na tela de telefone do site, que não tem a seta de formatos. O site tem duas: página inteira e folha. */
  const noTelefone = () => celular && (!!q('panel-phone-page') || !!q('file-preview-root')?.hasAttribute('data-is-mobile') || (!!q('file-preview-root') && !seta()));
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || !e.target.closest('[data-testid="generation-download"]')) return;
    const video = originalDe(videoDoPainel());
    if (ehVideo(video) && !peloSite.has(video.url)) { e.preventDefault(); e.stopPropagation(); baixarVideo(video); return; }
    const a = (seta() || noTelefone()) && originalDe(imagemDoPainel());
    if (!a) return; // original desconhecido: vale o download do site
    e.preventDefault(); e.stopPropagation();
    if (noTelefone()) folhaDeFormatos(a); else agir(a, 'baixar');
  }, true);
  let noMenu = null, noUsar = null;
  const completarMenus = () => {
    const usar = q('generation-use-menu-popover');
    if (usar && !noUsar?.isConnected) {
      const animar = document.querySelector('[data-testid=file-preview-root] button' + ANIMAR);
      const desenho = animar?.querySelector('svg')?.cloneNode(true);
      desenho?.setAttribute('style', 'width:20px;height:20px;flex:none;fill:currentColor');
      const item = (acao, ...dentro) => {
        const b = el('button', '', ...dentro);
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.addEventListener('click', (e) => { e.stopPropagation(); if (!e.isTrusted) return; q('generation-use-menu')?.click(); acao(); });
        return b;
      };
      const img = imagemDoPainel(), a = originalDe(img);
      const itens = [
        // Quem anima é o botão do site, com o clique da pessoa.
        ...(animar ? [item(() => animar.click(), ...(desenho ? [desenho] : []), animar.textContent.trim())] : []),
        ...(a ? ['ver', 'comparar', ...(celular ? ['compartilhar'] : [])].map((nome) => item(() => acaoDaFoto(nome, a, img), icone(nome), nomeDaAcao(nome, a))) : []),
      ];
      const marcavel = a || originalDe(videoDoPainel());
      if (celular && marcavel) itens.push(item(() => abrirFolha(t('etiquetas'), () => [fichasDeEtiqueta(marcavel)]), icone('etiqueta'), t('etiquetas')));
      if (itens.length) {
        const [h, r] = caixa();
        r.append(el('div', noTelefone() ? 'nomenu usar toque' : 'nomenu usar', ...itens));
        usar.prepend(h);
        noUsar = h;
      }
    }
    const pop = q('generation-download-popover');
    if (!pop || (noMenu?.isConnected && pop.contains(noMenu))) return;
    const a = originalDe(imagemDoPainel());
    if (!a) return;
    if (semConversao(a)) return;
    const [h, r] = caixa();
    r.append(listaDeFormatos(a, () => (seta() || q('generation-download'))?.click()));
    h.setAttribute('data-mp-formatos', '');
    pop.prepend(h);
    noMenu = h;
  };
  /** O app não converte estes: vale o que o site oferece. */
  const semConversao = (a) => /\.(svg|gif)$/i.test(semParametros(a.url));
  const listaDeFormatos = (a, antes) => {
    const escolher = (formato, ...dentro) => {
      const b = el('button', '', ...dentro);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      if (formato === ultimo) { b.setAttribute('aria-current', 'true'); b.title = t('ultimoUsado'); }
      b.addEventListener('click', (e) => { e.stopPropagation(); if (!e.isTrusted) return; antes(); agir(a, 'baixar', formato); });
      return b;
    };
    const linha = (formato, nome, dica) => escolher(formato, el('span', '', nome), el('small', '', t(dica)));
    const reduzido = el('button', '', el('span', '', t('baixarReduzido')), icone('adiante'));
    reduzido.type = 'button';
    reduzido.setAttribute('role', 'menuitem');
    reduzido.addEventListener('click', (e) => { e.stopPropagation(); if (e.isTrusted) entrarNasMedidas(lista, a, 'baixar', { formato: 'original', antes }); });
    const lista = el('div', 'formatos',
      linha('original', t('original'), 'originalDica'),
      reduzido,
      linha('png', 'PNG', 'semPerda'),
      el('div', 'jpeg', el('span', '', 'JPEG'), ...['baixa', 'media', 'alta'].map((k) => { const b = escolher('jpeg-' + k, t('q_' + k)); b.ariaLabel = 'JPEG, ' + t('q_' + k); return b; })),
      linha('webp', 'WebP', 'semPerda'),
      linha('pdf', 'PDF', 'pdfDica'),
      linha('jxl', 'JPEG XL', 'jxlDica'));
    return lista;
  };

  // Folha que sobe de baixo, só no celular. O botão de voltar do aparelho a fecha (ver `voltar`).
  let folhaAberta = null;
  const fecharFolhaNossa = () => { const havia = !!folhaAberta; folhaAberta?.remove(); folhaAberta = null; return havia; };
  const abrirFolha = (titulo, pecas) => {
    fecharFolhaNossa();
    const [h, r] = caixa();
    const veu = el('div', 'veu');
    veu.addEventListener('click', fecharFolhaNossa);
    const f = el('div', 'folha', el('div', 'puxador'), el('h2', '', titulo), ...pecas());
    f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true'); f.setAttribute('aria-label', titulo);
    // Puxar para baixo fecha, como nas folhas do site.
    let y0 = null;
    f.addEventListener('touchstart', (e) => { y0 = f.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    f.addEventListener('touchmove', (e) => { if (y0 !== null) f.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, { passive: true });
    f.addEventListener('touchend', (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) fecharFolhaNossa(); else f.style.transform = ''; });
    for (const tipo of ['pointerdown', 'mousedown', 'click', 'touchstart']) h.addEventListener(tipo, (e) => e.stopPropagation());
    r.append(veu, f);
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    document.body.append(h);
    folhaAberta = h;
  };
  const folhaDeFormatos = (a) => (semConversao(a) ? agir(a, 'baixar', 'original') : abrirFolha(t('baixarComo'), () => [listaDeFormatos(a, fecharFolhaNossa)]));

  // ---------- Quem está logado ----------
  let ultimaIdentidade = '', ultimoNome = '';
  const identificar = () => {
    const b = document.querySelector('[data-testid="boards-sidebar-profile-button"]');
    const nome = b?.textContent.match(/@[\p{L}\p{N}._-]+/u)?.[0];
    if (!nome) return;
    const foto = (b.querySelector('[data-testid="avatar-image"] img, img[data-testid="avatar-image"]') || document.querySelector('img[data-testid="avatar-image"]'))?.src || null;
    if (ultimaIdentidade === nome + foto) return;
    ultimaIdentidade = nome + foto;
    if (ultimoNome && ultimoNome !== nome) saldo = null; // era de outra pessoa
    ultimoNome = nome;
    invocar('identidade', { nome, foto }).then(enviarSaldo).catch(() => {});
  };

  // ---------- Campo de geração: ler ----------
  const pausa = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  /** Peça do React que está valendo agora para um elemento. A guardada no elemento pode ser a versão anterior. */
  const fibraAtual = (no) => {
    let f = no[Object.keys(no).find((k) => k.startsWith('__reactFiber$'))];
    while (f?.return) f = f.return;
    const pilha = [f?.stateNode?.current];
    while (pilha.length) {
      const x = pilha.pop();
      if (!x) continue;
      if (x.stateNode === no) return x;
      pilha.push(x.sibling);
      if (!(x.stateNode instanceof Element) || x.stateNode.contains(no)) pilha.push(x.child);
    }
    return null;
  };
  /** Estado da geração como o site o vê: `{ prompt, count, resolution, ... }`. Só leitura. */
  const barraDoSite = () => q('prompt-bar-v2') || q('prompt-bar');
  const contexto = () => {
    const barra = q('prompt-bar-v2');
    if (!barra && q('prompt-bar')) return contextoDaFolha();
    const achar = (o, nivel) => {
      if (!o || typeof o !== 'object' || nivel > 6) return null;
      if (Array.isArray(o)) { for (const x of o) { const r = achar(x, nivel + 1); if (r) return r; } return null; }
      const c = o.props?.context;
      return typeof c?.prompt === 'string' ? c : achar(o.props?.children, nivel + 1);
    };
    return barra ? achar({ props: fibraAtual(barra)?.memoizedProps }, 0) : null;
  };
  /** Na tela de celular o estado está nas primeiras peças dentro da folha do prompt. */
  const contextoDaFolha = () => {
    const casca = q('prompt-panel-shell');
    const pilha = [casca && fibraAtual(casca)?.child];
    for (let n = 0; pilha.length && n < 3000; n++) {
      const x = pilha.pop();
      if (!x) continue;
      const c = x.memoizedProps?.context;
      if (typeof c?.prompt === 'string') return c;
      pilha.push(x.sibling, x.child);
    }
    return null;
  };
  /** Modos que o app acompanha. No Áudio ele não mexe. */
  const MODOS = ['image', 'video'];
  const DO_SITE = ['prompt', 'count', 'omniReferenceTaskType']; // não são escolhas da pessoa
  const modoAtual = () => ['image', 'video', 'audio'].find((m) => q('mode-tab-' + m)?.ariaSelected === 'true');
  const modeloAtual = () => new URL(location.href).searchParams.get('model');
  const seletorDeModelo = () => (!q('prompt-bar-v2') && q('model-selector-fullscreen')) || q('model-selector');
  const lerConfig = () => {
    const c = contexto();
    const modelo = modeloAtual(), modo = modoAtual();
    // Na troca de modo, o endereço chega um instante depois: até lá o modelo ainda é do outro.
    if (!MODOS.includes(modo) || !modelo || !c || (new URL(location.href).searchParams.get('mode') ?? modo) !== modo) return null;
    const simples = ([k, v]) => !DO_SITE.includes(k) && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v && v.length <= 100 && !v.includes('://')));
    return { modo, modelo, modelo_nome: seletorDeModelo()?.textContent.trim().split('\n')[0] || '', opcoes: Object.fromEntries(Object.entries(c).filter(simples)), quantidade: c.count || 1 };
  };
  /** O que falta para a página ficar como a configuração pede. */
  const diferencas = (cfg) => { const c = contexto() || {}; return Object.entries(cfg.opcoes).filter(([k, v]) => c[k] !== v); };
  /** Vídeo sai um por vez: o site nem mostra a quantidade. */
  const quantidadeAtual = () => contexto()?.count ?? 1;
  const igual = (cfg) => modoAtual() === cfg.modo && modeloAtual() === cfg.modelo && quantidadeAtual() === cfg.quantidade && !diferencas(cfg).length;

  // ---------- Campo de geração: aplicar ----------
  // Usa os botões do próprio site e confere cada um. Clique ou tecla da pessoa no meio: para e avisa.
  let aplicando = false, interrompido = false;
  let levando = false; // uma referência do Android a caminho do campo
  let proximo = null; // pedido feito durante outro: o novo assume
  for (const tipo of ['pointerdown', 'keydown']) window.addEventListener(tipo, (e) => { if (aplicando && !levando && e.isTrusted && !e.target?.hasAttribute?.('data-mp-carregando')) interrompido = true; }, true);
  const ate = async (f, ms = 2500) => {
    const fim = performance.now() + ms;
    for (;;) {
      if (interrompido) throw 'interrompido';
      const v = f();
      if (v) return v;
      if (performance.now() > fim) return null;
      await pausa(30);
    }
  };
  const semJanelas = new CSSStyleSheet();
  semJanelas.replaceSync('[data-testid="settings-popover"],[data-testid="model-dropdown"],[data-testid=models-popup],[data-testid=models-popup-overlay],[role=dialog]:has([data-testid^=settings-option-]){opacity:0!important}');

  // A folha do prompt do celular: fechada, ela fica abaixo da tela e não aceita texto.
  const folhaFechada = () => { const f = !q('prompt-bar-v2') && q('collapsed-prompt-bar') && q('prompt-panel-shell'); return !!f && f.getBoundingClientRect().top >= innerHeight - 8; };
  const abrirPrompt = async () => {
    if (!folhaFechada()) return false;
    q('collapsed-prompt-bar').click();
    await ate(() => !folhaFechada());
    await pausa(450); // a folha termina de subir
    return true;
  };
  const fecharPrompt = async () => { q('prompt-sheet-scrim')?.click(); await pausa(450); };

  /** O código do modelo de um cartão da lista do celular: só existe no React. */
  const modeloDoCartao = (no) => {
    let f = no[Object.keys(no).find((k) => k.startsWith('__reactFiber$'))];
    for (let i = 0; f && i < 6; i++, f = f.return) if (typeof f.memoizedProps?.model?.id === 'string') return f.memoizedProps.model.id;
    return null;
  };
  const procurar = (campo, texto) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(campo, texto);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const escolherModeloNaFolha = async (cfg) => {
    const cartao = () => [...document.querySelectorAll('[data-testid=models-popup] [data-testid=model-card]')].find((x) => modeloDoCartao(x) === cfg.modelo);
    if (!q('models-popup')) seletorDeModelo()?.click();
    // A lista só é baixada na primeira vez que abre.
    if (!(await ate(() => q('models-popup'), 8000))) throw 'campo';
    let b = await ate(cartao, 1500);
    if (!b && q('models-search-input') && cfg.modelo_nome) { procurar(q('models-search-input'), cfg.modelo_nome); b = await ate(cartao, 2500); }
    b?.click();
    const certo = b && await ate(() => modeloAtual() === cfg.modelo && contexto(), 5000);
    if (q('models-popup')) { q('models-popup-overlay')?.click(); await ate(() => !q('models-popup'), 1200); }
    if (!certo) throw 'modelo';
    await pausa(120);
  };

  const escolherModelo = async (cfg) => {
    if (modeloAtual() === cfg.modelo) return;
    if (!q('prompt-bar-v2')) { await escolherModeloNaFolha(cfg); return; }
    const linha = () => document.querySelector(`[id="model-dropdown-row-${CSS.escape(cfg.modelo)}"] [data-testid="model-card"]`);
    if (!q('model-dropdown')) q('model-selector')?.click();
    if (!(await ate(() => q('model-dropdown')))) throw 'campo';
    let b = await ate(linha, 400);
    const busca = q('model-dropdown-search');
    if (!b && busca && cfg.modelo_nome) {
      // A lista curta não tem todos: procura pelo nome, como a pessoa faria.
      procurar(busca, cfg.modelo_nome);
      b = await ate(linha, 2000);
    }
    if (!b) { q('model-selector')?.click(); throw 'modelo'; }
    b.click();
    if (!(await ate(() => modeloAtual() === cfg.modelo && contexto(), 5000))) throw 'modelo';
    await pausa(120);
  };
  // No vídeo, áudio e rascunho são chaves fora da janela de opções. O rascunho vai primeiro: ele muda a resolução.
  const CHAVES = { draft: 'spec-draft', generateAudio: 'spec-audio' };
  const escolherOpcoes = async (cfg) => {
    const ligar = async () => {
      for (const [k, id] of Object.entries(CHAVES)) {
        if (typeof cfg.opcoes[k] !== 'boolean' || contexto()?.[k] === cfg.opcoes[k] || !q(id) || q(id).disabled) continue;
        q(id).click();
        await ate(() => contexto()?.[k] === cfg.opcoes[k], 800);
      }
    };
    await ligar();
    const botao = (k, v) => q(`settings-option-${k}-${v}`) || q(`advanced-option-${k}-${v}`);
    // No celular a quantidade fica dentro das opções, que abrem numa folha sem nome próprio.
    const naFolha = !q('prompt-bar-v2');
    const janela = () => (naFolha ? document.querySelector('[role=dialog] [data-testid^=settings-option-]')?.closest('[role=dialog]') : q('settings-popover'));
    if (!diferencas(cfg).length && !(naFolha && quantidadeAtual() !== cfg.quantidade)) return;
    if (!janela()) q('spec-params')?.click();
    if (await ate(janela)) {
      const mais = q('settings-advanced-toggle');
      if (mais && mais.ariaExpanded !== 'true') { mais.click(); await ate(() => mais.ariaExpanded === 'true', 500); }
      // Duas voltas: uma opção pode mexer em outra.
      for (let volta = 0; volta < 2; volta++) {
        for (const [k, v] of diferencas(cfg)) {
          const b = botao(k, v), campo = k === 'duration' && !b && q('duration-input');
          if (campo) procurar(campo, String(v)); else if (b && !b.disabled) b.click(); else continue;
          await ate(() => contexto()?.[k] === v, 800);
        }
      }
      if (naFolha) await escolherQuantidade(cfg.quantidade);
      if (janela()) { (naFolha ? janela() : q('spec-params'))?.click(); await ate(() => !janela(), 1200); }
      await ligar();
    }
  };
  const escolherQuantidade = async (n) => {
    for (let i = 0; i < 50; i++) {
      const atual = contexto()?.count;
      if (!atual || atual === n) return;
      const b = q(atual < n ? 'count-increment' : 'count-decrement');
      if (!b || b.disabled) return;
      b.click();
      if (!(await ate(() => contexto()?.count !== atual, 500))) return;
    }
  };
  const semEspaco = (s) => s.replace(/\s+/g, ' ').trim();
  const escrever = async (texto, como, liga = '\n') => {
    if (!q('prompt-editor')) q('collapse-prompt-btn')?.click();
    const campo = await ate(() => q('prompt-editor'));
    if (!campo) throw 'campo';
    const havia = contexto()?.prompt || '';
    campo.focus();
    const s = getSelection();
    s.selectAllChildren(campo);
    const junta = como === 'juntar' && semEspaco(havia);
    if (junta) s.collapseToEnd();
    await pausa(60);
    const dados = new DataTransfer();
    dados.setData('text/plain', junta ? liga + texto : texto);
    if (texto) campo.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dados, bubbles: true, cancelable: true }));
    // O editor do site (Lexical) apaga por este aviso, e o recusa para o navegador não repetir. O comando antigo ele ignora.
    else if (campo.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true }))) document.execCommand('delete');
    const quero = semEspaco(junta ? havia + liga + texto : texto);
    if (!(await ate(() => semEspaco(contexto()?.prompt || '') === quero, 1500))) throw 'texto';
  };

  /** Põe ou tira blocos do texto que está no campo agora. Só o fim muda, quando dá: imagens citadas no texto ficam como estão. */
  const escreverBlocos = async ({ blocos, outros = [], tirar }) => {
    const havia = contexto()?.prompt ?? '';
    // O bloco pode ter entrado no outro modo, com o texto dele.
    const dentro = blocos.flatMap((b) => [b.texto, b.video]).filter((x) => x && temBloco(havia, x));
    if (tirar && !dentro.length) return;
    const novo = dentro.length
      ? { texto: dentro.reduce((s, x, i) => trocarBloco(s, x, [...outros, ...dentro.slice(i + 1)]).texto, havia), fim: null }
      : trocarBloco(havia, (modoAtual() === 'video' && blocos[0].video) || blocos[0].texto);
    if (novo.fim && semEspaco(havia)) await escrever(novo.fim, 'juntar', '');
    else await escrever(novo.texto, 'substituir');
  };
  // Cliques seguidos em blocos: um de cada vez, sem perder nenhum.
  const fila = [];
  const usarBlocos = async (pedido) => {
    if (fila.push(pedido) > 1) return;
    for (; fila.length; fila.shift()) {
      while (aplicando) await pausa(40);
      await aplicar({ blocos: fila[0] });
    }
  };

  const opcaoQueFaltou = ([k, v]) => { const x = opcaoEmTexto(k, v, t) ?? v; return typeof v === 'boolean' ? `${t('op_' + k) || k}${typeof x === 'string' ? ': ' + x : ''}` : `${t('op_' + k) || k}: ${x}`; };
  const aplicar = async ({ perfil, texto, blocos, como = 'substituir' }, silencio = false) => {
    if (aplicando) { proximo = { perfil, texto, blocos, como }; interrompido = true; return; }
    aplicando = true; interrompido = false;
    try { montarFileira(); } catch { /* só o sinal de espera */ }
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, semJanelas];
    let subiu = false;
    try {
      const faltam = [];
      if (celular) subiu = await abrirPrompt();
      if (perfil) {
        const aba = () => q('mode-tab-' + perfil.modo);
        if (!(await ate(aba))) throw 'campo';
        if (modoAtual() !== perfil.modo) { aba().click(); if (!(await ate(() => modoAtual() === perfil.modo && contexto(), 5000))) throw 'campo'; await pausa(150); }
        await escolherModelo(perfil);
        await escolherOpcoes(perfil);
        await escolherQuantidade(perfil.quantidade);
        faltam.push(...diferencas(perfil).map(opcaoQueFaltou));
        if (quantidadeAtual() !== perfil.quantidade) faltam.push(`${t('op_count')}: ${perfil.quantidade}`);
        ativo = perfil.id ?? null;
      }
      if (texto) await escrever(texto, como);
      if (blocos) await escreverBlocos(blocos);
      if (faltam.length) aviso('aplicadoEmParte', 'erro', { lista: faltam.join(', ') });
      else if (!silencio && !blocos) aviso(perfil?.nome ? 'perfilAplicado' : 'tudoAplicado', 'ok', { nome: perfil?.nome });
    } catch (e) {
      if (proximo) return;
      const c = 'aplicar_' + (typeof e === 'string' ? e : 'campo');
      if (!silencio || e === 'modelo') aviso(t(c) ? c : 'aplicar_campo', 'erro', { nome: perfil?.modelo_nome || perfil?.modelo || '' });
    } finally {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== semJanelas);
      // Sem isto o teclado do celular subiria sozinho. Ao abrir o app, a folha volta a ficar recolhida.
      if (celular) q('prompt-editor')?.blur();
      if (subiu && silencio) await fecharPrompt();
      aplicando = false;
      const p = proximo;
      proximo = null;
      if (p) aplicar(p); else agendar();
    }
  };

  // ---------- Última configuração: repor ao abrir e gravar ----------
  let dados = { perfis: [], ultima: null, inicio: null, etiquetas: [], marcas: {} };
  let ativo = null;       // perfil aplicado por último
  let fase = 'parado';    // só grava depois de repor: antes disso o site ainda mostra os valores dele
  let gravada = '', esperaGravar = 0, modoGravado = '';
  const comecar = async () => {
    fase = 'repondo';
    let mexeu = false;
    const mexer = (e) => { if (e.isTrusted && q('prompt-panel-shell')?.contains(e.target)) mexeu = true; };
    addEventListener('pointerdown', mexer, true); addEventListener('keydown', mexer, true);
    try {
      dados = await invocar('geracao_ler');
      ativo = dados.ultima?.perfil_id ?? null;
      // Espera a página parar de mudar sozinha.
      const retrato = () => JSON.stringify([modoAtual(), modeloAtual(), contexto()]);
      for (let i = 0, antes = '', iguais = 0; i < 40 && iguais < 4; i++) { const r = retrato(); iguais = r === antes ? iguais + 1 : 0; antes = r; await pausa(200); }
      const doPerfil = dados.perfis.find((p) => p.id === dados.inicio);
      const u = MODOS.includes(dados.ultima?.modo) ? dados.ultima : null;
      if (!mexeu && (doPerfil || u)) {
        const texto = u?.texto && !semEspaco(contexto()?.prompt || '') ? u.texto : '';
        const perfil = doPerfil || { ...u, id: u.perfil_id };
        if (!igual(perfil) || texto) await aplicar({ perfil, texto }, true);
        ativo = perfil.id;
      }
    } catch { /* sem dados: segue com o que o site mostra */ } finally {
      removeEventListener('pointerdown', mexer, true); removeEventListener('keydown', mexer, true);
      fase = 'pronto';
      // Os botões do app entram antes de o carregamento sair: nada aparece depois.
      try { montar(); montarFileira(); } catch { /* o site mudou nesta parte */ }
      esconderCarregando();
      agendar();
    }
  };
  const acompanhar = () => {
    if (!barraDoSite() || !tabela) return;
    if (fase === 'parado') { comecar(); return; }
    if (fase !== 'pronto' || aplicando) return;
    const cfg = lerConfig();
    if (!cfg) {
      const m = modoAtual();
      if (m === 'audio' && m !== modoGravado) { modoGravado = m; gravada = ''; clearTimeout(esperaGravar); invocar('geracao_modo', { modo: m }).catch(() => {}); }
      return;
    }
    modoGravado = cfg.modo;
    const pedido = { config: cfg, texto: contexto().prompt, perfilId: perfilAtivo()?.id ?? null };
    const chave = JSON.stringify(pedido);
    if (chave === gravada) return;
    gravada = chave;
    clearTimeout(esperaGravar);
    esperaGravar = setTimeout(() => { invocar('geracao_ultima', pedido).catch(() => {}); }, 300);
  };

  // ---------- Fileira de perfis ----------
  let fileira = null, fileiraDesenhada = '';
  /** Só os do modo em que o site está, na ordem do Alt+número. */
  const perfisDoModo = () => { const m = modoAtual(); return dados.perfis.filter((p) => p.modo === m); };
  const perfilAtivo = () => perfisDoModo().find((p) => p.id === ativo);
  const usarPerfil = (p) => aplicar({ perfil: p });
  const abrirLateral = (aba) => invocar('lateral', { aba }).catch(erro);
  const montarFileira = () => {
    const barra = barraDoSite();
    if (!barra || !tabela || fase === 'parado' || !MODOS.includes(modoAtual())) { fileira?.h.remove(); fileira = null; return; }
    if (!fileira?.h.isConnected) {
      const [h, r] = caixa();
      const f = el('div', celular ? 'fileira toque' : 'fileira');
      r.append(f);
      h.style.cssText = `display:block;width:100%;font-family:${getComputedStyle(document.body).fontFamily}`;
      for (const tipo of ['pointerdown', 'mousedown', 'click']) h.addEventListener(tipo, (e) => e.stopPropagation());
      if (q('prompt-bar-v2')) barra.prepend(h); else barra.before(h);
      fileira = { h, f }; fileiraDesenhada = '';
    }
    fileira.h.toggleAttribute('claro', siteClaro());
    const perfis = perfisDoModo(), p = perfilAtivo();
    const alterado = !!p && !aplicando && !igual(p);
    const chave = JSON.stringify([perfis, ativo, alterado, aplicando, idioma]);
    if (chave === fileiraDesenhada) return;
    fileiraDesenhada = chave;
    const botao = (classe, dica, acao, ...dentro) => {
      const b = el('button', classe, ...dentro);
      b.type = 'button'; b.title = dica; b.setAttribute('aria-label', dica);
      b.addEventListener('click', (e) => { if (e.isTrusted) acao(); });
      return b;
    };
    const rolagem = fileira.f.firstChild?.scrollLeft || 0;
    const lista = el('div', 'lista', ...perfis.map((x, i) => {
      const resumo = [x.modelo_nome || x.modelo, ...Object.entries(x.opcoes).map(([k, v]) => opcaoEmTexto(k, v, t)).filter((v) => v !== null)].join(' · ');
      // O botão tem o tamanho do nome. Sem espaço, só os nomes longos encolhem, com "…".
      const b = botao(x.nome.length > 16 ? 'ficha perfil longo' : 'ficha perfil', `${x.nome}: ${resumo}${!celular && i < 9 ? ` (Alt+${i + 1})` : ''}`, () => usarPerfil(x), x.nome);
      b.setAttribute('aria-pressed', String(x.id === ativo));
      return b;
    }));
    const extras = aplicando ? [el('span', 'alterado', estrelas(true))] : alterado ? [el('span', 'alterado', t('alterado')),
      botao('ficha', t('atualizarDica', { nome: p.nome }), () => { const c = lerConfig(); if (c) invocar('perfil_atualizar', { id: p.id, config: c }).then(() => aviso('perfilAtualizado', 'ok', { nome: p.nome }), erro); }, t('atualizar')),
      botao('ficha', t('voltarPerfilDica', { nome: p.nome }), () => usarPerfil(p), t('voltarPerfil'))] : [];
    fileira.f.replaceChildren(lista, ...(celular && extras.length ? [el('div', 'resto', ...extras)] : extras),
      botao('ficha so', t('salvarAtual'), () => abrirLateral('novo-perfil'), icone('salvar')),
      botao('ficha', t('promptsDica'), () => abrirLateral('prompts'), icone('prompts'), t('prompts')));
    lista.scrollLeft = rolagem;
    const marcada = lista.querySelector('[aria-pressed=true]');
    if (marcada && (marcada.offsetLeft < lista.scrollLeft || marcada.offsetLeft + marcada.offsetWidth > lista.scrollLeft + lista.clientWidth)) lista.scrollLeft = marcada.offsetLeft - 8;
  };

  // A seleção do Affinity entra como se a pessoa tivesse colado uma imagem no campo: quem recebe, confere e envia é o site.
  const receber = (base64) => {
    const dentro = new DataTransfer();
    dentro.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'affinity.jpg', { type: 'image/jpeg' }));
    const colar = new ClipboardEvent('paste', { clipboardData: dentro, bubbles: true, cancelable: true });
    q('prompt-editor')?.dispatchEvent(colar);
    avisoAtual?.remove();
    if (!colar.defaultPrevented) aviso('aplicar_campo', 'erro');
  };

  // ---------- Referência da câmera ou da galeria, no Android ----------
  // O arquivo entra pela janela de escolha do próprio site: quem confere, envia e guarda é ele. O app só aperta o que a pessoa apertaria.
  const espacos = () => [...document.querySelectorAll('button[data-slot-id]')];
  /** Um espaço cheio tem, logo depois dele, o botão de tirar o arquivo. */
  const cheio = (b) => {
    const l = [...document.querySelectorAll('button[data-slot-id],[data-testid=thumbnail-remove]')];
    return b.dataset.filled === 'true' || l[l.indexOf(b) + 1]?.dataset.testid === 'thumbnail-remove';
  };
  /** Quantos segundos de vídeo o espaço aceita: só existe no React. */
  const segundosDe = (b) => {
    let f = b[Object.keys(b).find((k) => k.startsWith('__reactFiber$'))];
    for (let i = 0; f && i < 8; i++, f = f.return) { const s = f.memoizedProps?.config?.maxDurationSec; if (typeof s === 'number') return Math.floor(s); }
    return null;
  };
  const livres = () => espacos().filter((b) => !b.disabled && ['image', 'video'].includes(b.dataset.kind) && !cheio(b))
    .map((b) => ({ id: b.dataset.slotId, tipo: b.dataset.kind, nome: b.textContent.trim().slice(0, 30), segundos: b.dataset.kind === 'video' ? segundosDe(b) : null }));
  const referencias = async () => {
    let achados = [], abriu = false;
    try {
      while (aplicando) await pausa(40);
      interrompido = false;
      if (!livres().length) abriu = await abrirPrompt();
      await ate(() => (achados = livres()).length, 1500);
      if (abriu && !achados.length) await fecharPrompt();
    } catch { /* a pessoa mexeu na página: vale o que já se viu */ }
    invocar('referencia_espacos', { espacos: achados, campo: !!barraDoSite() }).catch(() => {});
  };

  const semEscolha = new CSSStyleSheet();
  semEscolha.replaceSync('[data-testid=media-picker],[role=dialog]:has([data-testid=media-picker]){opacity:0!important}');
  // Enquanto o site envia, um toque perdido fecharia a janela dele ou apertaria outra coisa. Cancelar e Voltar continuam valendo.
  for (const tipo of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
    addEventListener(tipo, (e) => {
      if (!levando || !e.isTrusted || e.target === avisoAtual) return;
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    }, { capture: true, passive: false });
  }
  const referenciar = async ({ id, espaco, nome, tipo, bytes }) => {
    while (aplicando) await pausa(40);
    aplicando = levando = true; interrompido = false;
    const desistir = el('button', 'acao', t('cancelar'));
    desistir.onclick = () => { interrompido = true; };
    mostrar([el('span', 'espera', estrelas(true)), el('span', '', el('b', '', t('referenciaEnviando'))), desistir], '', 0);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, semJanelas, semEscolha];
    const cheios = () => q('prompt-panel-shell')?.querySelectorAll('[data-testid=thumbnail-remove]').length ?? document.querySelectorAll('[data-testid=thumbnail-remove]').length;
    try {
      const partes = [];
      for (let i = 0; i < bytes; i += PARTE) {
        if (interrompido) throw 'interrompido';
        partes.push(Uint8Array.from(atob(await invocar('referencia_parte', { id, inicio: i })), (c) => c.charCodeAt(0)));
      }
      await abrirPrompt();
      const lugar = await ate(() => espacos().find((b) => b.dataset.slotId === espaco && !b.disabled));
      if (!lugar) throw 'espaco';
      const antes = cheios();
      lugar.click();
      const entrada = await ate(() => q('media-picker-file-input'), 5000);
      if (!entrada) throw 'espaco';
      // "1/30 selected": muda quando o site termina de receber.
      const conta = () => /\d+\s*\/\s*\d+/.exec(q('media-picker')?.textContent || '')?.[0];
      const tinha = conta(), desde = performance.now();
      const dentro = new DataTransfer();
      dentro.items.add(new File(partes, nome, { type: tipo }));
      entrada.files = dentro.files;
      entrada.dispatchEvent(new Event('change', { bubbles: true }));
      const recebeu = () => {
        if (!q('media-picker')) return true; // vídeo: o site fecha a janela sozinho
        const usar = q('media-picker-confirm');
        return usar && !usar.disabled && (conta() !== tinha || (!tinha && performance.now() - desde > 1500));
      };
      // Meio minuto, mais o tempo de uma internet lenta.
      if (!(await ate(recebeu, 30000 + bytes / 150))) throw 'recusada';
      q('media-picker-confirm')?.click();
      if (!(await ate(() => !q('media-picker') && cheios() > antes, 15000))) throw 'recusada';
      aviso('referenciaPronta');
    } catch (e) {
      // Recusada: a janela do site fica à vista, com o motivo. Nos outros casos ela se fecha.
      if (e !== 'recusada') q('media-picker-close')?.click();
      aviso(e === 'interrompido' ? 'referenciaDesistiu' : e === 'espaco' ? 'referenciaEspaco' : 'referenciaRecusada', 'erro');
    } finally {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== semJanelas && x !== semEscolha);
      aplicando = levando = false;
      invocar('referencia_fim', { id }).catch(() => {});
      const p = proximo;
      proximo = null;
      if (p) aplicar(p); else agendar();
    }
  };

  // Gerações em andamento: o site guarda a lista das que ainda não terminaram. O app só lê e conta.
  let vivas = new Set(), andava = false;
  const pendentes = () => { try { return JSON.parse(localStorage.getItem('ai-playground-pending') || '[]').map((x) => [String(x.taskId), x.asset.timestamp]); } catch { return []; } };
  const verGeracoes = () => {
    const lista = pendentes();
    const ids = new Set(lista.map((x) => x[0]));
    const acabou = [...vivas].some((x) => !ids.has(x));
    // Com mais de uma hora, o próprio site desiste dela.
    vivas = new Set(lista.filter((x) => Date.now() - x[1] < 3600000).map((x) => x[0]));
    const andando = vivas.size > 0;
    if (!acabou && andando === andava) return;
    andava = andando;
    invocar('geracao_andamento', { andando, acabou }).catch(() => {});
  };
  setInterval(verGeracoes, 2000);

  // Histórico: o app só observa quando a própria pessoa manda gerar.
  const anotar = () => {
    const cfg = lerConfig();
    const texto = contexto()?.prompt;
    if (cfg && texto && semEspaco(texto) && ultimaIdentidade && !aplicando) invocar('geracao_feita', { config: cfg, texto }).catch(() => {});
  };
  let gerouEm = 0;
  document.addEventListener('click', (e) => { const b = e.isTrusted && e.target.closest?.('[data-testid=generate-button],[data-testid=generate-btn],[data-testid=generate-cta]'); if (b && !b.disabled) { gerouEm = Date.now(); anotar(); } }, true);
  // Conta com texto, imagem anexada, geração recente ou busca em curso não é fechada sozinha.
  const ocupada = () => {
    const texto = contexto()?.prompt ?? q('prompt-editor')?.textContent ?? '';
    const andando = [...document.querySelectorAll('[data-testid=progress-container],[data-testid=progress-circular]')].some((x) => x.getClientRects().length);
    return !!semEspaco(texto) || levando || andando || vivas.size > 0 || !!escolhida || buscas.size > 0 || ocupado || Date.now() - gerouEm < 30 * 60000
      || !!(q('prompt-bar-v2') || q('prompt-panel-shell'))?.querySelector('img[src^="blob:"],img[src*="cloud-storage"]');
  };

  // ---------- Etiquetas ----------
  const CORES = ['#24C7C2', '#FFB340', '#FF6B6B', '#42C6FF', '#A78BFA', '#FF47FF', '#8BD450', '#B3B3B3'];
  const etiquetasDe = (a) => dados.marcas?.[semParametros(a.url)] || [];
  // Na grade, uma faixa fina com as cores embaixo da foto. É só estilo, na moldura que o site já tem: nenhuma peça nova e nada muda de tamanho.
  const MARCA = 'data-mp-etiquetas';
  const faixas = new CSSStyleSheet();
  let pintadas = '', haMarcas = false;
  const vistasPeloReact = new WeakMap(); // imagem -> [endereço, original]: procurar no React a cada passada sairia caro
  const daGrade = (img, porUrl) => {
    const base = semParametros(img.currentSrc || img.src);
    const achado = originais.get(base) || porUrl.get(base);
    if (achado || !base || !doPicsart(base)) return achado;
    const [antes, visto] = vistasPeloReact.get(img) || [];
    if (antes === base) return visto;
    const a = peloReact(img, base);
    if (a) vistasPeloReact.set(img, [base, a]);
    return a;
  };
  /** A moldura do tamanho da foto, já posicionada pelo site. Sem ela, a foto fica sem faixa. */
  const moldura = (img) => {
    const r = img.getBoundingClientRect();
    if (r.width < 64) return null; // miniatura de pasta
    for (let e = img.parentElement, n = 0; e && n < 3; e = e.parentElement, n++) {
      const m = e.getBoundingClientRect();
      if (Math.abs(m.width - r.width) > 12 || Math.abs(m.height - r.height) > 12) return null;
      if (getComputedStyle(e).position !== 'static') return e;
    }
    return null;
  };
  const pintarFaixas = () => {
    const ha = Object.keys(dados.marcas || {}).length > 0;
    if (!ha && !haMarcas) return;
    haMarcas = ha;
    const cor = new Map((dados.etiquetas || []).map((e) => [e.id, CORES[e.cor]]));
    const porUrl = new Map([...originais.values()].map((a) => [semParametros(a.url), a]));
    const agora = new Map();
    for (const img of document.images) {
      const a = daGrade(img, porUrl);
      const ids = a && !img.closest('[data-testid=file-preview-root]') ? etiquetasDe(a).filter((i) => cor.has(i)).join('-') : '';
      const m = ids && moldura(img);
      if (m) agora.set(m, ids);
    }
    for (const m of document.querySelectorAll(`[${MARCA}]`)) if (!agora.has(m)) m.removeAttribute(MARCA);
    for (const [m, ids] of agora) if (m.getAttribute(MARCA) !== ids) m.setAttribute(MARCA, ids);
    const regras = [...new Set(agora.values())].sort().map((ids) => {
      const c = ids.split('-').map((i) => cor.get(Number(i)));
      return `[${MARCA}="${ids}"]::after{content:""!important;position:absolute!important;inset:auto 0 0 0!important;height:6px!important;z-index:2!important;pointer-events:none!important;background:linear-gradient(90deg,${c.map((x, i) => `${x} ${i * 100 / c.length}% ${(i + 1) * 100 / c.length}%`)})!important}`;
    }).join('');
    if (regras !== pintadas) { pintadas = regras; faixas.replaceSync(regras); }
    if (!document.adoptedStyleSheets.includes(faixas)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, faixas];
  };
  const fichasDeEtiqueta = (a) => {
    const foto = { url: a.url, previa: a.mini || null, nome: a.nome };
    const fichas = (dados.etiquetas || []).map((e) => {
      const b = el('button', '', el('i'), el('span', '', e.nome));
      const marcar = (sim) => b.setAttribute('aria-checked', String(sim));
      b.setAttribute('role', 'menuitemcheckbox');
      b.style.setProperty('--cor', CORES[e.cor]);
      marcar(etiquetasDe(a).includes(e.id));
      b.addEventListener('click', (c) => {
        if (!c.isTrusted) return;
        const sim = b.getAttribute('aria-checked') !== 'true';
        marcar(sim);
        invocar('foto_marcar', { foto, etiqueta: e.id, marcada: sim }).catch((x) => { marcar(!sim); erro(x); });
      });
      return b;
    });
    const nova = el('button', '', icone('mais'), t('etiqueta'));
    nova.title = t('etiquetaNova');
    nova.setAttribute('role', 'menuitem');
    nova.addEventListener('click', (c) => { fecharMenu(); fecharFolhaNossa(); if (c.isTrusted) invocar('foto_marcar', { foto, etiqueta: null, marcada: true }).catch(erro); });
    const g = el('div', 'etiquetas', ...fichas, nova);
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', t('etiquetas'));
    return g;
  };

  // ---------- Botão direito, arrastar e atalhos ----------
  const imagemEm = (e) => document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.tagName === 'IMG' && originalDe(x));
  let menu = null;
  const fecharMenu = () => { menu?.remove(); menu = null; if (botaoReduzir) botaoReduzir.ariaExpanded = 'false'; };
  /** Menu solto na página, sempre inteiro dentro da janela. `fim`: `x` é o lado direito dele. */
  const flutuar = (x, y, fim, ...pecas) => {
    fecharMenu();
    const [h, r] = caixa();
    const m = el('div', 'menu', ...pecas);
    m.setAttribute('role', 'menu');
    r.append(m);
    // Para o site, um clique aqui não é um clique fora da foto.
    for (const tipo of ['pointerdown', 'mousedown', 'click']) h.addEventListener(tipo, (e) => e.stopPropagation());
    h.style.fontFamily = getComputedStyle(document.body).fontFamily;
    document.body.append(h);
    const encaixar = () => {
      m.style.left = Math.max(8, Math.min(fim ? x - m.offsetWidth : x, innerWidth - m.offsetWidth - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
    };
    encaixar();
    new ResizeObserver(encaixar).observe(m); // o conteúdo pode mudar com ele aberto
    menu = h;
    m.querySelector('[role=menuitem]').focus();
    return m;
  };
  document.addEventListener('contextmenu', (e) => {
    fecharMenu();
    const img = imagemEm(e), a = e.isTrusted && originalDe(img);
    // Na grade do celular, segurar o dedo é a seleção do próprio site.
    if (!a || (celular && !img.closest('[data-testid=file-preview-root]'))) return;
    e.preventDefault(); e.stopPropagation();
    if (ehVideo(a)) {
      const b = el('button', '', icone('baixar'), t('baixar'));
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', (c) => { fecharMenu(); if (c.isTrusted) agir(a, 'baixar'); });
      flutuar(e.clientX, e.clientY, false, b, fichasDeEtiqueta(a));
      return;
    }
    if (celular) {
      const acao = (nome) => { const b = el('button', '', icone(nome), nomeDaAcao(nome, a)); b.type = 'button'; b.addEventListener('click', (c) => { fecharFolhaNossa(); if (!c.isTrusted) return; if (nome === 'baixar') folhaDeFormatos(a); else acaoDaFoto(nome, a, img); }); return b; };
      const menorNaFolha = el('button', '', icone('reduzir'), t('copiarReduzido'));
      menorNaFolha.type = 'button';
      menorNaFolha.addEventListener('click', (c) => { if (c.isTrusted) abrirFolha(t('copiarReduzido'), () => [listaDeMedidas(a, 'copiar', { antes: fecharFolhaNossa, semTitulo: true })]); });
      abrirFolha(t('estaFoto'), () => [acao('copiar'), menorNaFolha, ...['compartilhar', 'baixar', 'ver', 'comparar'].map(acao), fichasDeEtiqueta(a)]);
      return;
    }
    const item = (nome) => {
      const b = el('button', '', icone(nome), nomeDaAcao(nome, a));
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', (c) => { fecharMenu(); if (c.isTrusted) acaoDaFoto(nome, a, img); });
      return b;
    };
    const menor = (acao) => {
      const seta = icone('adiante'), b = el('button', '', icone('reduzir'), nomeReduzido(acao), seta);
      seta.classList.add('mais');
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', (c) => { if (c.isTrusted) entrarNasMedidas(m, a, acao, { antes: fecharMenu }); });
      return b;
    };
    const m = flutuar(e.clientX, e.clientY, false, item('copiar'), ...(semConversao(a) ? [] : [menor('copiar')]), item('baixar'), ...(semConversao(a) ? [] : [menor('baixar')]), item('ver'), item('comparar'), fichasDeEtiqueta(a));
  }, true);
  document.addEventListener('pointerdown', (e) => { if (menu && e.target !== menu && e.target !== grupo) fecharMenu(); }, true);

  document.addEventListener('dragstart', (e) => {
    const a = !celular && e.isTrusted && originalDe(imagemEm(e));
    if (!a || ehVideo(a)) return;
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
    if (e.key === 'Escape' && menu) { fecharMenu(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    // Nos menus do app, as setas mexem no controle de tamanho; no site, elas trocariam de foto.
    if (/^(Arrow|Home|End|Page)/.test(e.key) && [menu, noMenu, folhaAberta].includes(e.target)) { e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape' && escolhida && e.isTrusted) largarEscolhida();
    const perfil = e.isTrusted && e.altKey && !e.ctrlKey && !e.shiftKey && !e.repeat && perfisDoModo()[Number(/^Digit([1-9])$/.exec(e.code)?.[1]) - 1];
    if (perfil) { e.preventDefault(); e.stopPropagation(); usarPerfil(perfil); return; }
    if (!e.isTrusted || !e.ctrlKey || e.altKey || e.repeat) return;
    if (e.shiftKey && e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); invocar('foco', { ligado: !foco }).catch(() => {}); }
    // Pedir o menu do site durante o foco é sair dele.
    if (foco && !e.shiftKey && e.code === 'KeyB' && !e.target.closest?.('input,textarea,[contenteditable]')) sairDoFoco(e);
    if (e.shiftKey && e.code === 'KeyC') { e.preventDefault(); e.stopPropagation(); copiarAtual(); }
    if (!e.shiftKey && e.code === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); abrirLateral('prompts'); }
    if (e.key === 'Enter' && q('prompt-editor')?.contains(e.target)) { gerouEm = Date.now(); anotar(); }
    const n = !e.shiftKey && /^Digit([1-5])$/.exec(e.code)?.[1];
    if (n) { e.preventDefault(); e.stopPropagation(); invocar('atalho_conta', { id: Number(n) }).catch(() => {}); }
  }, true);

  const sairDoFoco = (e) => {
    invocar('foco', { ligado: false }).catch(() => {});
    // Menu aberto no site e só escondido pelo app: o pedido já está atendido, e o site não pode fechá-lo agora.
    if (!q('boards-sidebar-show-button')) { e.preventDefault(); e.stopPropagation(); }
  };
  document.addEventListener('click', (e) => { if (foco && e.isTrusted && e.target.closest?.('[data-testid="boards-sidebar-show-button"]')) sairDoFoco(e); }, true);
  // O site acha que o agente escondido pelo foco está aberto, e o clique o fecharia. Aqui, um clique já mostra.
  document.addEventListener('click', (e) => {
    const painel = foco && e.isTrusted && q('agent-panel');
    if (!painel || !painel.hasAttribute('data-mp-fora') || !e.target.closest?.('[data-testid=agent-mode-switch-workspace],[data-agent-button][aria-pressed=true]')) return;
    painel.removeAttribute('data-mp-fora');
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  const copiarAtual = () => {
    const img = imagemDoPainel();
    if (!img) { aviso('abraImagem', 'erro'); return; }
    agir(originalDe(img), 'copiar');
  };

  // ---------- Observação da página, com pausa de 150 ms ----------
  let espera = 0, estavaNoPlayground = noPlayground();
  /** Entrou no Playground sem abrir a página de novo (depois do login, por exemplo). */
  const verEntrada = () => { const aqui = noPlayground(); if (aqui && !estavaNoPlayground && fase === 'parado') mostrarCarregando(); estavaNoPlayground = aqui; };
  const agendar = () => { if (!espera) espera = setTimeout(() => { espera = 0; if (!document.body) return; for (const f of [verEntrada, montar, verCargaFoto, identificar, acompanhar, montarFileira, verGeracoes, pintarFaixas]) try { f(); } catch { /* o site mudou nesta parte: as outras continuam */ } }, 150); };
  const observar = () => { new MutationObserver(() => {
    // Antes de pintar, para nada pular na tela.
    try { if (!grupo?.isConnected && q('generation-download')) montar(); verCargaFoto(); completarMenus(); } catch { /* o site mudou nesta parte */ }
    agendar();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src', 'aria-pressed', 'aria-selected'] });
    // A foto só ganha tamanho quando termina de chegar, e isso não muda nada na página.
    document.addEventListener('load', (e) => { if (e.target instanceof HTMLImageElement) agendar(); }, true);
    agendar(); };
  const nascer = () => { vestir(); try { mostrarCarregando(); } catch { /* sem a tela de carregamento, o site abre como sempre */ } observar(); };
  if (document.documentElement) nascer();
  else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); nascer(); } }).observe(document, { childList: true });

  // ---------- O que o app chama ----------
  Object.defineProperty(window, '__multiPicsart', { value: Object.freeze({
    aviso: (c, tipo, v) => aviso(c, tipo, v),
    falhou: (codigo) => erro(codigo),
    receber,
    ...(celular ? { referencias, referenciar } : {}),
    perfis: (novos) => { dados = novos; if (!dados.perfis.some((p) => p.id === ativo)) ativo = null; agendar(); },
    usar: (pedido) => { if (pedido.blocos) usarBlocos(pedido); else aplicar(pedido); },
    foco: definirFoco,
    // Foto da lista de etiquetas. Se ela está na página, vale o endereço que o site acabou de dar.
    foto: ({ url, previa, nome }, acao) => {
      const base = semParametros(url);
      agir([...originais.values()].find((a) => semParametros(a.url) === base) || { url, previa: '', mini: previa, bytes: null, nome, ficha: null }, acao);
    },
    ocupada,
    /** Botão de voltar do Android: fecha o que estiver aberto, de cima para baixo. `false` deixa o app decidir. */
    voltar: () => {
      if (levando) { interrompido = true; return true; }
      if (fecharFolhaNossa()) return true;
      if (escolhida) { largarEscolhida(); return true; }
      // Algumas folhas do site ficam na página mesmo fechadas: só conta o que está à vista.
      const aVista = (id) => { const e = q(id), r = e?.getBoundingClientRect(); return r?.width && r.top < innerHeight && r.bottom > 0 && e.checkVisibility({ visibilityProperty: true }) ? e : null; };
      const janela = document.querySelector('[role=dialog] [data-testid^=settings-option-]')?.closest('[role=dialog]');
      const alvo = q('models-popup') ? q('models-popup-overlay') : janela
        || (q('generation-use-menu-popover') && q('generation-use-menu')) || (q('three-dot-dropdown-container')?.querySelector('[data-testid=dropdown-item]') && q('three-dot-button'))
        || (q('base-bottom-sheet') && q('overlay')) || q('item-preview-sheet')?.querySelector('[data-testid=overlay]') || aVista('phone-sheet-close') || aVista('panel-close') || (!folhaFechada() && !q('prompt-bar-v2') && q('prompt-sheet-scrim'));
      if (!alvo) return false;
      alvo.click();
      return true;
    },
    lingua: definirLingua,
    linguaMudou,
    linguaCerta,
    noAffinity: (trocada) => { aviso(trocada ? 'trocadaNoAffinity' : 'aplicadaNoAffinity'); verAffinity(); },
    formatos: (padrao, usado) => { preferido = padrao; ultimo = usado; agendar(); },
    voceEsta: (nome, id) => {
      mostrar([el('span', '', el('span', '', t('voceEsta')), el('b', '', nome || t('conta', { n: id })))], 'topo', 1800);
    },
    textos: (nova, escolha) => {
      tabela = nova;
      const s = linguasDoPC[0];
      definirLingua(escolha);
      idioma = escolha !== 'sistema' ? escolha : nova[s] ? s : s.startsWith('pt') ? 'pt-PT' : s.startsWith('es') ? 'es' : 'en';
      grupo?.remove(); grupo = null; largarEscolhida(); agendar();
    },
  }) });
})();
