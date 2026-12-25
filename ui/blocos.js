// Blocos dentro do texto do prompt. O mesmo código vale para o painel (o que está marcado) e para a página (pôr e tirar).

/** Onde o bloco começa, quando está inteiro entre pontuações. -1 se não está: "luz suave da manhã" não tem o bloco "luz suave". */
export function acharBloco(texto, bloco) {
  for (let i = texto.indexOf(bloco); i >= 0; i = texto.indexOf(bloco, i + 1)) {
    if (/(^|[,;.:!?(\n])\s*$/.test(texto.slice(0, i)) && /^\s*($|[,;.:!?)\n])/.test(texto.slice(i + bloco.length))) return i;
  }
  return -1;
}
/** Põe no fim ou tira, com a vírgula que o ligava. `fim` é só o acréscimo, quando dá para não mexer no resto. */
export function trocarBloco(texto, bloco) {
  const i = acharBloco(texto, bloco);
  if (i < 0) {
    const base = texto.trimEnd();
    const fim = (!base ? '' : /[,;.:!?(]$/.test(base) ? ' ' : ', ') + bloco;
    return { texto: base + fim, fim: base === texto ? fim : null };
  }
  const antes = texto.slice(0, i), depois = texto.slice(i + bloco.length);
  if (/,\s*$/.test(antes)) return { texto: antes.replace(/,\s*$/, '') + depois, fim: null };
  return { texto: /^\s*,/.test(depois) ? antes + depois.replace(/^\s*,\s*/, '') : (antes.trimEnd() + depois).trim(), fim: null };
}
