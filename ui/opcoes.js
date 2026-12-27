// Como as opções de uma geração aparecem nas listas. Vale para o painel e para a página.

/** "15 s", "com áudio". `null` para o que é só do funcionamento do site. */
export function opcaoEmTexto(nome, valor, t) {
  if (nome === 'duration') return `${valor} s`;
  if (nome === 'generateAudio') return t(valor ? 'comAudio' : 'semAudio');
  if (nome === 'draft') return valor ? t('rascunho') : null;
  if (nome === 'colorDepth') return /^\d+$/.test(valor) ? `${valor} bits` : valor;
  return typeof valor === 'boolean' || nome === 'promptExpansionMode' || (valor === 'auto' && /task/i.test(nome)) ? null : valor;
}
