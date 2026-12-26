// Ponte entre a página do PicsArt e o app Android. A compilação põe `src-tauri/pagina.js`, o mesmo do PC, no lugar marcado.
// O app só escuta endereços https do picsart.com, só a janela principal e só os pedidos de uma lista fechada (ver `Ponte.kt`).
(() => {
  'use strict';
  const canal = window.mpPonte;
  if (window.top !== window || !canal) return;
  const enviar = canal.postMessage.bind(canal);
  const esperas = new Map();
  let vez = 0;
  canal.onmessage = (e) => {
    let r;
    try { r = JSON.parse(e.data); } catch { return; }
    const [certo, errado] = esperas.get(r.n) || [];
    esperas.delete(r.n);
    if ('erro' in r) errado?.(r.erro); else certo?.(r.certo ?? null);
  };
  const ponteAndroid = (comando, dados = {}) => new Promise((certo, errado) => {
    esperas.set(++vez, [certo, errado]);
    enviar(JSON.stringify({ n: vez, comando, dados }));
  });

  // Arquivos que o site monta na página, como um vídeo: só ela consegue ler, então ela mesma entrega ao app.
  const montados = new Map();
  const criarEndereco = URL.createObjectURL;
  URL.createObjectURL = function (o) {
    const url = Reflect.apply(criarEndereco, this, [o]);
    if (o instanceof Blob) { montados.set(url, o); setTimeout(() => montados.delete(url), 60000); }
    return url;
  };
  Object.defineProperty(window, '__mpArquivo', { value: async (url, nome) => {
    const blob = montados.get(url);
    if (!blob) return;
    const PARTE = 3 * 1024 * 1024;
    let id;
    try {
      id = await ponteAndroid('arquivo_inicio', { nome, bytes: blob.size });
      for (let i = 0; i < blob.size; i += PARTE) {
        const dados = await new Promise((certo, errado) => {
          const l = new FileReader();
          l.onload = () => certo(l.result.slice(l.result.indexOf(',') + 1));
          l.onerror = () => errado('rede');
          l.readAsDataURL(blob.slice(i, i + PARTE));
        });
        await ponteAndroid('entrega_parte', { id, dados });
      }
      await ponteAndroid('arquivo_fim', { id, tipo: blob.type });
      window.__multiPicsart?.aviso('salvo', 'ok');
    } catch (e) {
      if (id) ponteAndroid('entrega_cancelar', { id }).catch(() => {});
      window.__multiPicsart?.falhou(String(e));
    }
  } });
  /* PAGINA */
})();
