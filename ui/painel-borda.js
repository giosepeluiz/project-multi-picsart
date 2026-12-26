// Borda do painel lateral: arrastar muda a largura, clique duplo volta à automática. Pelo teclado: setas e Home.
import { $, invocar } from './comum.js';

const PASSO = 24;
export const ligarBorda = () => {
  const borda = $('#borda');
  let pedida = null, enviando = false;
  // Um pedido por vez: enquanto a janela se ajeita, só o último vale.
  const mudar = async (largura, gravar) => {
    pedida = { largura, gravar };
    if (enviando) return;
    enviando = true;
    while (pedida) { const p = pedida; pedida = null; await invocar('painel_largura', p).catch(() => {}); }
    enviando = false;
  };
  borda.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    borda.setPointerCapture(e.pointerId);
    // A posição é a da tela: o painel anda junto com o mouse.
    const inicio = e.screenX, antes = innerWidth;
    let mexeu = false;
    const andar = (m) => { mexeu ||= Math.abs(m.screenX - inicio) > 2; if (mexeu) mudar(antes + inicio - m.screenX, false); };
    const soltar = (m) => {
      borda.removeEventListener('pointermove', andar);
      if (mexeu) mudar(antes + inicio - m.screenX, true);
    };
    borda.addEventListener('pointermove', andar);
    borda.addEventListener('lostpointercapture', soltar, { once: true });
  });
  borda.addEventListener('dblclick', () => mudar(null, true));
  borda.addEventListener('keydown', (e) => {
    const passo = { ArrowLeft: PASSO, ArrowRight: -PASSO }[e.key];
    if (!passo && e.key !== 'Home') return;
    e.preventDefault();
    mudar(passo ? innerWidth + passo : null, true);
  });
};
