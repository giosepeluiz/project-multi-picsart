// Campos dos prompts: acha no texto o que muda a cada uso e devolve o texto pronto.
// `[nome]` pede um valor. `NOME: [valor]` e `[NOME: valor]` são variáveis: o nome fica no prompt e só o valor muda.
const PARES = [['true', 'false'], ['yes', 'no'], ['on', 'off'], ['sim', 'não'], ['sí', 'no'], ['verdadeiro', 'falso']];
const NUMERO = /^(auto|none|null|default|[-+]?\d+([.,]\d+)?\s*(%|\p{L}{1,3})?|\d+\s*[:x×/]\s*\d+)$/iu;
const MARCA = String.raw`(?:(?:[-*•]|\d+[.)])\s+)?`;
export const VALOR_MAXIMO = 500;

/** Escolhas de um valor: `a|b|c`, ou o par de um sim ou não, com as mesmas maiúsculas. */
export const opcoesDe = (valor) => {
  if (valor.includes('|')) {
    const o = [...new Set(valor.split('|').map((s) => s.trim()).filter(Boolean))];
    return o.length > 1 ? o : [];
  }
  const par = PARES.find((p) => p.includes(valor.toLowerCase()));
  if (!par) return [];
  const inicial = valor[0] !== valor[0].toLowerCase();
  return par.map((s) => (inicial && valor.length > 1 && valor === valor.toUpperCase() ? s.toUpperCase() : inicial ? s[0].toUpperCase() + s.slice(1) : s));
};
const ehValor = (s) => NUMERO.test(s) || opcoesDe(s).length > 0;
/** Nome com cara de variável: DOOR_NUMBER, wideAngle, HDR. */
const ehVariavel = (s) => /\p{L}/u.test(s) && ((/^[\p{L}\p{N}_.-]+$/u.test(s) && (s.includes('_') || /\p{Ll}\p{Lu}/u.test(s))) || (s.length > 1 && s === s.toUpperCase()));
const serveDeNome = (s) => !!s && s.length <= 60 && /\p{L}/u.test(s);
/** Nome digitado pela pessoa, sem o que quebraria o campo. */
export const limparNome = (s) => s.replace(/[[\]:=\s]+/g, ' ').trim().slice(0, 60).trim();
export const limparValor = (s) => s.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, VALOR_MAXIMO);

const analisar = (linha, m) => {
  const dentro = m[1].trim();
  if (!dentro) return null;
  const antes = linha.slice(0, m.index), depois = linha.slice(m.index + m[0].length);
  const iniDentro = m.index + 1 + m[1].indexOf(dentro), fimDentro = iniDentro + dentro.length;
  const cru = antes.slice(-90).match(/([^,;|(){}[\]:=]*)[:=]["'`*]*\s*$/)?.[1] || '';
  const rotulo = cru.replace(/^(?:[\s>#*•"'`-]+|\d+[.)]\s+)+/, '').replace(/[\s"'`*]+$/, '');
  if (serveDeNome(rotulo) && !/^["'{]/.test(dentro) && dentro.length <= VALOR_MAXIMO && (ehVariavel(rotulo) || ehValor(dentro) || dentro === rotulo)) {
    const nomeIni = antes.lastIndexOf(rotulo), vazio = dentro.toLowerCase() === rotulo.toLowerCase();
    return { forma: 'valor', nome: rotulo, valor: vazio ? '' : dentro, antigo: ehValor(dentro) ? null : dentro, manter: '', nomeIni, nomeFim: nomeIni + rotulo.length };
  }
  const v = dentro.match(/^([^:=]+?)(\s*[:=]\s*)(.*)$/);
  if (v && serveDeNome(v[1]) && !v[3].startsWith('//') && v[3].length <= VALOR_MAXIMO) {
    const sozinho = new RegExp(`^\\s*${MARCA}$`).test(antes) && /^\s*[.,;]?\s*$/.test(depois);
    return { forma: 'linha', nome: v[1], valor: v[3], manter: ehVariavel(v[1]) || sozinho ? v[1] + (v[2].trim() === v[2] && !v[3] ? v[2] + ' ' : v[2]) : '', nomeIni: iniDentro, nomeFim: iniDentro + v[1].length };
  }
  return dentro.length <= 60 ? { forma: 'nome', nome: dentro, valor: '', manter: '', nomeIni: iniDentro, nomeFim: fimDentro } : null;
};

/**
 * Lê os campos na ordem em que aparecem. O mesmo nome em dois lugares é um campo só, a menos que os valores sejam diferentes.
 * Um título `# assim` dá nome ao grupo dos campos que vêm depois.
 */
export const lerCampos = (texto) => {
  const campos = new Map(), partes = [];
  let grupo = '', inicio = 0;
  for (const linha of texto.split('\n')) {
    const titulo = linha.includes('[') ? null : linha.match(/^\s*#{1,6}\s+(\S.*)$/);
    if (titulo) grupo = titulo[1].replace(/[\s#:]+$/, '').slice(0, 80);
    for (const m of linha.matchAll(/\[([^[\]]{1,570})\]/g)) {
      const a = analisar(linha, m);
      if (!a) continue;
      let chave = a.nome;
      for (let n = 2; campos.get(chave)?.valor && a.valor && campos.get(chave).valor !== a.valor; n++) chave = `${a.nome.slice(0, 57)} ${n}`;
      const parte = { ...a, campo: chave, ini: inicio + m.index, fim: inicio + m.index + m[0].length, nomeIni: inicio + a.nomeIni, nomeFim: inicio + a.nomeFim };
      partes.push(parte);
      const c = campos.get(chave) || { nome: chave, rotulo: a.nome, grupo, valor: '', antigo: null, partes: [] };
      c.valor ||= a.valor;
      c.antigo ??= a.antigo ?? null;
      c.partes.push(parte);
      campos.set(chave, c);
    }
    inicio += linha.length + 1;
  }
  for (const c of campos.values()) {
    c.opcoes = opcoesDe(c.valor);
    c.inicial = c.valor.includes('|') && c.opcoes.length ? c.opcoes[0] : c.valor;
  }
  return { partes, campos: [...campos.values()] };
};

/** Valores já usados. Prompts de antes da 0.7.0 guardavam pelo que estava entre colchetes. */
export const lembrados = (valores, c) => valores?.[c.nome] ?? (c.antigo && valores?.[c.antigo]) ?? [];
/** O que aparece ao usar: o último valor, ou o que está no texto. */
export const sugerido = (valores, c) => { const u = lembrados(valores, c)[0]; return u && (!c.opcoes.length || c.opcoes.includes(u)) ? u : c.inicial; };

/** Troca pedaços do texto, cada um `[início, fim, novo]`. */
export const trocar = (texto, trocas) => [...trocas].sort((a, b) => b[0] - a[0]).reduce((s, [i, f, novo]) => s.slice(0, i) + novo + s.slice(f), texto);

/** Texto pronto. Campo em branco usa o valor do texto; sem valor nenhum, fica como está. */
export const preencher = (texto, respostas) => {
  const { partes, campos } = lerCampos(texto);
  const porNome = new Map(campos.map((c) => [c.nome, c]));
  return trocar(texto, partes.flatMap((p) => { const v = respostas[p.campo] || porNome.get(p.campo).inicial; return v ? [[p.ini, p.fim, p.manter + v]] : []; }));
};

/** Trocas no texto para um campo mudar de nome ou de valor inicial. */
export const mudarCampo = (texto, c, { nome = c.rotulo, valor = c.valor }) => c.partes.map((p) => {
  if (p.forma === 'nome') return [p.nomeIni, p.nomeFim, nome];
  if (p.forma === 'linha') return [p.ini, p.fim, `[${nome}${p.manter ? p.manter.slice(p.nome.length) : ': '}${valor}]`];
  // Sem cara de variável, `Luz: [suave]` seria lido como um campo chamado "suave": o nome passa para dentro.
  if (valor && !ehVariavel(nome) && !ehValor(valor)) return [p.nomeIni, p.fim, `[${nome}: ${valor}]`];
  return [p.nomeIni, p.fim, `${nome}${texto.slice(p.nomeFim, p.ini)}[${valor || nome}]`];
});
/** Trocas para um campo voltar a ser texto comum. */
export const desfazerCampo = (c, valor) => c.partes.map((p) => [p.ini, p.fim, p.forma === 'linha' ? p.manter + (p.valor || valor || '') : valor || p.valor || p.nome]);

/**
 * Trecho escolhido vira campo. Em `NOME: valor`, só o valor entra nos colchetes; com várias linhas, cada variável vira o seu campo.
 * `null` quando não há variável: o trecho inteiro é um campo.
 */
export const variaveisEm = (trecho) => {
  const linhas = trecho.split('\n'), forma = new RegExp(`^(\\s*${MARCA})([^[\\]:=]{1,60}?)(\\s*[:=]\\s*)([^[\\]]{1,${VALOR_MAXIMO}}?)(\\s*)$`);
  let achou = false;
  const novas = linhas.map((l) => {
    const m = l.match(forma);
    if (!m || !serveDeNome(m[2]) || !(ehVariavel(m[2]) || ehValor(m[4]))) return l;
    achou = true;
    return `${m[1]}${m[2]}${m[3]}[${m[4]}]${m[5]}`;
  });
  return achou ? novas.join('\n') : null;
};
