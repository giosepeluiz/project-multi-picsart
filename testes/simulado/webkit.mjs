// A mesma conversa de cdp.mjs com o navegador do Linux (WebKitGTK), que fala outro protocolo.
import { ate } from './cdp.mjs';

/** Telas abertas: o inspetor só as mostra numa página, sem lista em JSON. */
export const telas = async (porta) => {
  const pagina = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
  return [...pagina.matchAll(/<div class="targeturl">([^<]*)<\/div>[\s\S]*?'(\/socket\/\d+\/\d+\/WebPage)/g)].map(([, url, s]) => ({ url: url.replaceAll('&amp;', '&'), ws: `ws://127.0.0.1:${porta}${s}` }));
};

export async function ligar({ ws: endereco }) {
  const ws = new WebSocket(endereco);
  const espera = new Map(), erros = [], nos = new Map();
  const guardar = (x) => { nos.set(x.nodeId, x); (x.children || []).forEach(guardar); (x.shadowRoots || []).forEach(guardar); };
  let n = 0, alvo = null;
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === 'Target.targetCreated' && d.params.targetInfo.type === 'page' && !d.params.targetInfo.isProvisional) alvo = d.params.targetInfo.targetId;
    if (d.method === 'Target.didCommitProvisionalTarget') alvo = d.params.newTargetId;
    if (d.method !== 'Target.dispatchMessageFromTarget') return;
    const r = JSON.parse(d.params.message);
    if (r.id && espera.has(r.id)) { const [ok, erro] = espera.get(r.id); espera.delete(r.id); r.error ? erro(new Error(r.error.message)) : ok(r.result); }
    else if (r.method === 'DOM.setChildNodes') { const mae = nos.get(r.params.parentId); if (mae) mae.children = r.params.nodes; r.params.nodes.forEach(guardar); }
    else if (r.method === 'Console.messageAdded' && r.params.message.level === 'error' && r.params.message.source === 'javascript') erros.push(`${r.params.message.text} (${r.params.message.url}:${r.params.message.line})`);
  };
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  await ate(() => alvo, 'alvo do inspetor');
  const manda = (method, params = {}) => new Promise((ok, erro) => {
    espera.set(++n, [ok, erro]);
    ws.send(JSON.stringify({ id: 1e6 + n, method: 'Target.sendMessageToTarget', params: { targetId: alvo, message: JSON.stringify({ id: n, method, params }) } }));
  });
  await manda('Runtime.enable');
  await manda('Console.enable');
  const js = async (expression) => {
    let r = await manda('Runtime.evaluate', { expression: `Promise.resolve((0,eval)(${JSON.stringify(expression)}))` });
    r = await manda('Runtime.awaitPromise', { promiseObjectId: r.result.objectId, returnByValue: true });
    if (r.wasThrown) throw new Error(r.result.description || String(r.result.value));
    return r.result.value;
  };
  // Texto e botões dentro do Shadow DOM fechado, que o JavaScript da página não alcança.
  const sombra = async () => {
    // A página chega em pedaços: pede o resto, também de dentro de cada sombra.
    nos.clear();
    const { root } = await manda('DOM.getDocument');
    guardar(root);
    await manda('DOM.requestChildNodes', { nodeId: root.nodeId, depth: -1 });
    for (const x of [...nos.values()].filter((y) => y.nodeName === '#document-fragment' && y.childNodeCount && !y.children)) await manda('DOM.requestChildNodes', { nodeId: x.nodeId, depth: -1 });
    const achados = [], texto = (x) => (x.nodeType === 3 ? x.nodeValue : (x.children || []).map(texto).join(' '));
    const anda = (x, dentro) => { if (dentro && ['BUTTON', 'P', 'DIV'].includes(x.nodeName)) achados.push({ id: x.nodeId, tag: x.nodeName, texto: texto(x).replace(/\s+/g, ' ').trim() }); (x.shadowRoots || []).forEach((y) => anda(y, true)); (x.children || []).forEach((y) => anda(y, dentro)); };
    anda(root, false);
    return achados;
  };
  return {
    manda, js, sombra, erros, fechar: () => ws.close(),
    clicar: (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e?.getBoundingClientRect().width)throw Error('invisível: '+${JSON.stringify(sel)});for(const t of ['pointerdown','mousedown','pointerup','mouseup'])e.dispatchEvent(new MouseEvent(t,{bubbles:true,composed:true,button:0}));e.click()})()`),
    /** Centro de um botão da sombra, dentro da tela dele. */
    ondeSombra: async (inicio) => {
      const a = (await sombra()).filter((x) => x.tag === 'BUTTON' && x.texto.startsWith(inicio)).at(-1);
      if (!a) throw new Error('sem botão ' + inicio);
      const { object } = await manda('DOM.resolveNode', { nodeId: a.id });
      const r = await manda('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){const r=this.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}', returnByValue: true });
      return r.result.value;
    },
    foto: async () => {
      const [w, h] = await js('[innerWidth,innerHeight]');
      return Buffer.from((await manda('Page.snapshotRect', { x: 0, y: 0, width: w, height: h, coordinateSystem: 'Viewport' })).dataURL.split(',')[1], 'base64');
    },
  };
}
