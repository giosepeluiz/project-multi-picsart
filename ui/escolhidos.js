// Quais blocos estão no prompt, e quais deles pedem coisas diferentes para a mesma parte.
import { acharTrecho, frasesDe, temBloco } from './blocos.js';

/** O texto do bloco que está no prompt: o de imagem ou o de vídeo. */
export const textoUsado = (texto, b) => [b.texto, b.video].find((x) => x && temBloco(texto, x));
/** Na ordem do prompt. Conta a última frase de cada um: as primeiras podem ser também de outro bloco. */
export const escolhidos = (texto, blocos) => blocos.map((b) => [b, textoUsado(texto, b)]).filter(([, x]) => x)
  .map(([b, x]) => [b, Math.max(...frasesDe(x).map((f) => acharTrecho(texto, f)))]).sort((x, y) => x[1] - y[1]).map(([b]) => b);
/** Vazio combina com tudo. O bloco da pessoa, e o de fábrica sem tipo próprio, valem pelo grupo. */
export const tipoDe = (b) => b.tipo ?? (b.grupo === 'outros' ? '' : b.grupo);
/** Os tipos com mais de um bloco: `[tipo, blocos]`. */
export const conflitos = (lista) => {
  const porTipo = new Map();
  for (const b of lista) if (tipoDe(b)) porTipo.set(tipoDe(b), [...(porTipo.get(tipoDe(b)) || []), b]);
  return [...porTipo].filter(([, l]) => l.length > 1);
};
