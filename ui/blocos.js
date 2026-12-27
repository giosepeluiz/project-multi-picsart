// Blocos dentro do texto do prompt. O mesmo código vale para o painel (o que está marcado) e para a página (pôr e tirar).

// Entre dois números, vírgula, ponto e dois-pontos não separam: "f/2.8" não tem o trecho "f/2".
const ANTES = /(^|[;!?(\n]|(?<!\d)[,.:]|[,.:]\s)\s*$/, DEPOIS = /^\s*($|[;!?)\n]|[,.:](?!\d))/;
/** Onde o trecho começa, quando está inteiro entre pontuações. -1 se não está: "luz suave da manhã" não tem o trecho "luz suave". */
export function acharTrecho(texto, trecho) {
  for (let i = texto.indexOf(trecho); i >= 0; i = texto.indexOf(trecho, i + 1)) {
    if (ANTES.test(texto.slice(0, i)) && DEPOIS.test(texto.slice(i + trecho.length))) return i;
  }
  return -1;
}
/** As partes de um bloco. Ele está no texto quando todas estão: assim dois blocos dividem uma frase igual, sem repetir. */
export function frasesDe(bloco) { return bloco.split(/(?<!\d),|,(?!\d)|[;\n]/).map((x) => x.trim()).filter(Boolean); }
export function temBloco(texto, bloco) { const l = frasesDe(bloco); return l.length > 0 && l.every((x) => acharTrecho(texto, x) >= 0); }

function tirarTrecho(texto, trecho) {
  const i = acharTrecho(texto, trecho);
  if (i < 0) return texto;
  const antes = texto.slice(0, i), depois = texto.slice(i + trecho.length);
  if (/,\s*$/.test(antes)) return antes.replace(/,\s*$/, '') + depois;
  return /^\s*,/.test(depois) ? antes + depois.replace(/^\s*,\s*/, '') : (antes.trimEnd() + depois).trim();
}
/**
 * Põe no fim, sem repetir frase que já está lá, ou tira, com a vírgula que o ligava e sem levar a frase que é também de outro bloco.
 * `fim` é só o acréscimo, quando dá para não mexer no resto.
 */
export function trocarBloco(texto, bloco, outros = []) {
  const minhas = frasesDe(bloco);
  if (!temBloco(texto, bloco)) {
    const novas = minhas.filter((x) => acharTrecho(texto, x) < 0);
    const base = texto.trimEnd();
    const fim = (!base ? '' : /[,;.:!?(]$/.test(base) ? ' ' : ', ') + (novas.length === minhas.length ? bloco : novas.join(', '));
    return { texto: base + fim, fim: base === texto ? fim : null };
  }
  const deOutros = new Set(outros.filter((x) => x !== bloco && temBloco(texto, x)).flatMap(frasesDe));
  const minhasSo = minhas.filter((x) => !deOutros.has(x));
  return { texto: (minhasSo.length ? minhasSo : minhas).reduce(tirarTrecho, texto), fim: null };
}
