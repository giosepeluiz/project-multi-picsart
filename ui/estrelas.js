/**
 * Estrelas de quatro pontas do carregamento, desenho próprio. Usadas nas telas do app e, embutidas pelo Rust, dentro do site.
 * A animação fica na folha de estilo de cada lado: classes `grande` e `po`.
 * @param {boolean} mini versão para dentro de um botão, na cor do texto
 * @returns {SVGSVGElement}
 */
export function estrelas(mini = false) {
  const no = (nome, v, ...filhos) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', nome);
    for (const k in v) e.setAttribute(k, v[k]);
    e.append(...filhos);
    return e;
  };
  const estrela = (x, y, z, cor, classe) => {
    const d = z * .14;
    return no('path', { class: classe, fill: cor, d: `M${x} ${y - z}Q${x + d} ${y - d} ${x + z} ${y}Q${x + d} ${y + d} ${x} ${y + z}Q${x - d} ${y + d} ${x - z} ${y}Q${x - d} ${y - d} ${x} ${y - z}Z` });
  };
  const grandes = (cor) => [[40, 54, 32], [74, 24, 16], [78, 74, 10]].map(([x, y, z]) => estrela(x, y, z, cor, 'grande'));
  if (mini) return no('svg', { viewBox: '0 0 96 96', width: 20, height: 20, class: 'mini', 'aria-hidden': 'true' }, ...grandes('currentColor'));
  const parada = (offset, c) => no('stop', { offset, 'stop-color': c });
  // Poeira mágica: sobe, brilha e some.
  const poeira = [-34, -12, 14, 48, 82, 104, 128].map((x, i) => {
    const p = estrela(x, 96 + (i % 3) * 14, 3 + (i % 3), ['#FF47FF', '#42C6FF', '#FFFFFF'][i % 3], 'po');
    p.style.animationDelay = -i * .55 + 's';
    return p;
  });
  return no('svg', { viewBox: '0 0 96 96', 'aria-hidden': 'true' },
    no('defs', {}, no('linearGradient', { id: 'mp-brilho', x1: 0, y1: 0, x2: 1, y2: 1 }, parada(0, '#FF47FF'), parada(.55, '#A78BFA'), parada(1, '#42C6FF'))),
    ...grandes('url(#mp-brilho)'), ...poeira);
}
