// Conversa com as telas do app pelo protocolo de depuração: cliques e teclas reais, sem biblioteca externa.
export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
export const ate = async (f, oque, ms = 15000) => {
  const fim = Date.now() + ms;
  for (;;) {
    const v = await Promise.resolve().then(f).catch(() => null);
    if (v) return v;
    if (Date.now() > fim) throw new Error('tempo esgotado: ' + oque);
    await dormir(80);
  }
};
export const telas = async (porta) => (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).filter((t) => t.type === 'page');

export async function ligar(alvo) {
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let n = 0;
  const espera = new Map();
  const console_ = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const [ok, erro] = espera.get(d.id); espera.delete(d.id); d.error ? erro(new Error(d.error.message)) : ok(d.result); }
    else if (d.method === 'Runtime.exceptionThrown') console_.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  };
  const manda = (method, params = {}) => new Promise((ok, erro) => { espera.set(++n, [ok, erro]); ws.send(JSON.stringify({ id: n, method, params })); });
  await manda('Runtime.enable');
  const js = async (expression) => {
    const r = await manda('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const mouse = (type, x, y, extra = {}) => manda('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const clicarEm = async (x, y, button = 'left') => { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y, { button }); await mouse('mouseReleased', x, y, { button }); };
  /** Os botões vermelhos só agem segurados; `ms` menor que 900 é um toque curto. */
  const segurarEm = async (x, y, ms = 1100) => { await mouse('mouseMoved', x, y, { button: 'none' }); await mouse('mousePressed', x, y); await dormir(ms); await mouse('mouseReleased', x, y).catch(() => {}); };
  const centro = async (sel) => { const p = await js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return r.width?[r.x+r.width/2,r.y+r.height/2]:null})()`); if (!p) throw new Error('invisível: ' + sel); return p; };
  // Texto e posição dentro do Shadow DOM fechado, que o JavaScript da página não alcança.
  const sombra = async () => {
    const { root } = await manda('DOM.getDocument', { depth: -1, pierce: true });
    const achados = [];
    const texto = (x) => (x.nodeValue && x.nodeType === 3 ? x.nodeValue : (x.children || []).map(texto).join(' '));
    const anda = (x, dentro) => { if (dentro && ['BUTTON', 'P', 'DIV'].includes(x.nodeName)) achados.push({ id: x.nodeId, tag: x.nodeName, texto: texto(x).replace(/\s+/g, ' ').trim() }); (x.shadowRoots || []).forEach((y) => anda(y, true)); (x.children || []).forEach((y) => anda(y, dentro)); };
    anda(root, false);
    return achados;
  };
  /** O texto em negrito dentro de um elemento da sombra. */
  const negrito = async (nodeId) => (await manda('DOM.querySelector', { nodeId, selector: 'b' })).nodeId;
  const clicarSombra = async (inicio, tag = 'BUTTON') => {
    const a = (await sombra()).filter((x) => x.tag === tag && x.texto.startsWith(inicio)).at(-1);
    if (!a) throw new Error('sem botão ' + inicio);
    const { model: { content: c } } = await manda('DOM.getBoxModel', { nodeId: a.id });
    await clicarEm((c[0] + c[4]) / 2, (c[1] + c[5]) / 2);
  };
  return {
    manda, js, mouse, clicarEm, centro, sombra, negrito, clicarSombra, erros: console_, fechar: () => ws.close(),
    segurarEm, segurar: async (sel, ms) => segurarEm(...(await centro(sel)), ms),
    clicar: async (sel, botao) => clicarEm(...(await centro(sel)), botao),
    digitar: (text) => manda('Input.insertText', { text }),
    tecla: async (key, code, vk, modifiers = 0) => { await manda('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers }); await manda('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers }); },
    foto: async () => Buffer.from((await manda('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
  };
}
/** O meio de um botão do app que só tem desenho, pela dica dele. */
export const porDica = async (t, dica) => {
  const { root } = await t.manda('DOM.getDocument', { depth: -1, pierce: true });
  const achar = (n) => (n.nodeName === 'BUTTON' && n.attributes?.some((a, i, l) => a === 'title' && l[i + 1] === dica) ? n : [...(n.shadowRoots || []), ...(n.children || []), ...(n.contentDocument ? [n.contentDocument] : [])].map(achar).find(Boolean));
  const { model: { content: c } } = await t.manda('DOM.getBoxModel', { nodeId: achar(root).nodeId });
  return [(c[0] + c[4]) / 2, (c[1] + c[5]) / 2];
};
