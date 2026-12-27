// Aba Blocos: trechos de estilo, luz, câmera, filme, época ou movimento que entram e saem do texto com um clique.
import { el, icone, idiomaEmUso } from './comum.js';
import { conflitos, escolhidos, textoUsado } from './escolhidos.js';

const GRUPOS = ['estilo', 'luz', 'camera', 'equipamento', 'filme', 'epoca', 'pb', 'movimento', 'outros'];

/** `p` são as peças e os dados do painel. */
export const abaBlocos = (p) => {
  const { t, chamar } = p;
  let editando = false;
  let aberta = false; // a lista dos escolhidos
  let conferir = 0;
  // Fica na página o tempo todo: assim o leitor de tela lê cada alerta novo.
  const dito = el('p', { className: 'so-leitor', role: 'status' });
  document.body.append(dito);
  const dizer = (s) => { if (dito.textContent !== s) dito.textContent = s; };
  const comImagens = () => p.dados().blocosImagens !== 'nao';
  /** Miniaturas ou só os nomes, como num explorador de arquivos. */
  const alternar = (desenho, dica, valor) => p.soIcone(desenho, t(dica), () => chamar('definir', { chave: 'blocosImagens', valor }), { ariaPressed: String(comImagens() === (valor === 'sim')) });
  const emVideo = () => p.dados().ultima?.modo === 'video';
  // No modo Áudio o app não acompanha o texto: nenhum bloco aparece marcado.
  const texto = () => (emVideo() || p.dados().ultima?.modo === 'image' ? p.dados().ultima.texto : '');
  /** O que vai para o prompt no modo em que o site está. */
  const textoDe = (b) => (emVideo() && b.video) || b.texto;
  const gruposAgora = () => (emVideo() ? ['movimento', ...GRUPOS.filter((g) => g !== 'movimento')] : GRUPOS);

  const editar = (b) => p.abrirForm(() => {
    const nome = el('input', { value: b.nome, maxLength: 40, required: true });
    const trecho = el('textarea', { value: b.texto, rows: 6, maxLength: 600, required: true });
    const grupo = el('select', {}, ...GRUPOS.map((g) => el('option', { value: g, selected: g === b.grupo }, t('grupo_' + g))));
    const excluir = async () => {
      if (await chamar('bloco_excluir', { id: b.id }) === undefined) return;
      p.fecharForm();
      p.recado(t('excluido', { nome: b.nome }), p.pilula(t('desfazer'), () => chamar('bloco_salvar', { bloco: { ...b, id: null } })));
    };
    return [el('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (await chamar('bloco_salvar', { bloco: { id: b.id, grupo: grupo.value, nome: nome.value, texto: trecho.value } }) !== undefined) p.fecharForm();
    } },
      p.campo(t('nome'), nome), p.campo(t('texto'), trecho, t('blocoDica')), p.campo(t('grupo'), grupo),
      el('div', { className: 'acoes' }, el('button', { type: 'submit', className: 'pilula destaque' }, t('salvar')), p.pilula(t('cancelar'), p.fecharForm),
        ...(b.id ? [p.pilula(t('excluir'), excluir, 'perigo', 'excluir')] : [])))];
  });

  /** A foto de exemplo. As de movimento são minivídeos, que ficam parados para quem desligou as animações no sistema. */
  const foto = (b, jeito) => {
    const img = el('img', { src: `blocos/${b.mini}.webp`, alt: '', width: 800, height: 600, draggable: false, ...jeito });
    return b.mini.startsWith('mov-') ? el('picture', {}, el('source', { srcset: `blocos/${b.mini}-anim.webp`, media: '(prefers-reduced-motion: no-preference)' }), img) : img;
  };
  const usado = (b) => !!textoUsado(texto(), b);
  // Quem confere o resultado é o texto que o site aceitou: a tela muda quando ele chega.
  const mandar = async (ids, tirar) => { clearTimeout(conferir); await chamar('blocos_usar', { ids, tirar }); conferir = setTimeout(p.redesenhar, 1500); };
  const usar = (b) => mandar([b.id], false);
  /** A foto grande, com o texto inteiro que vai para o prompt. */
  const ampliar = (b) => {
    const janela = el('dialog', { className: 'ampliado', ariaLabel: b.nome, onclose: () => janela.remove(), onclick: (e) => { if (e.target === janela) janela.close(); } },
      foto(b),
      p.soIcone('fechar', t('fechar'), () => janela.close(), { className: 'icone sobre-foto' }),
      el('div', {}, el('b', {}, b.nome), el('small', { className: 'cinza' }, t('grupo_' + b.grupo)), el('p', {}, textoDe(b)),
        p.pilula(t(usado(b) ? 'blocoTirar' : 'blocoPor'), () => { janela.close(); usar(b); }, 'destaque')));
    document.body.append(janela);
    janela.showModal();
  };
  const ficha = (b) => {
    const dentro = !editando && usado(b);
    // Com imagens, o bloco da pessoa mostra o próprio texto no lugar do exemplo.
    const exemplo = !comImagens() ? [] : [b.mini ? foto(b, { loading: 'lazy', decoding: 'async' }) : el('span', { className: 'trecho', ariaHidden: 'true', 'data-texto': b.texto })];
    const botao = el('button', { type: 'button', className: 'ficha' + (exemplo.length ? ' com-imagem' : ''), title: textoDe(b), ariaPressed: String(dentro), onclick: async (e) => {
      if (editando) { editar(b); return; }
      // Marca na hora e confere depois, com o texto que o site aceitou.
      e.currentTarget.ariaPressed = String(!dentro);
      await usar(b);
    } }, ...exemplo, exemplo.length ? el('span', { className: 'nome' }, b.nome) : b.nome);
    return b.mini && comImagens() ? el('div', { className: 'com-lupa' }, botao, p.soIcone('zoom-mais', `${t('ampliar')}: ${b.nome}`, () => ampliar(b), { className: 'icone sobre-foto' })) : botao;
  };

  /** Embaixo, sempre à vista: quantos estão no prompt, quais são e quais não combinam. */
  const base = () => {
    const lista = editando ? [] : escolhidos(texto(), p.dados().blocos);
    if (!lista.length) { aberta = false; dizer(''); return []; }
    const brigas = conflitos(lista), naBriga = new Set(brigas.flatMap(([, l]) => l));
    const tirar = (l) => { document.getElementById('escolhidos')?.focus(); mandar(l.map((b) => b.id), true); };
    const juntos = (l) => new Intl.ListFormat(idiomaEmUso(p.dados().idioma)).format(l.map((b) => b.nome));
    const conflito = ([tipo, l]) => t('blocosConflito', { nomes: juntos(l), tipo: t('tipo_' + tipo) || t('grupo_' + tipo) });
    dizer(brigas.map(conflito).join(' '));
    const alerta = ([tipo, l]) => el('div', { className: 'alerta' }, icone('alerta'),
      el('div', {}, el('p', {}, conflito([tipo, l])),
        p.pilula(t('ficarSoCom', { nome: l.at(-1).nome }), () => tirar(l.slice(0, -1)), 'pequena')));
    const linha = (b) => el('li', {}, ...(comImagens() && b.mini ? [foto(b)] : []),
      el('span', {}, el('b', {}, b.nome), el('small', { className: 'cinza' }, t('grupo_' + b.grupo))),
      ...(naBriga.has(b) ? [icone('alerta')] : []), p.soIcone('fechar', t('blocoTirarNome', { nome: b.nome }), () => tirar([b])));
    return [el('div', { className: 'escolhidos', role: 'group', ariaLabel: t('blocos') },
      el('div', { className: 'dentro' }, ...brigas.map(alerta),
        ...(aberta ? [el('ul', {}, ...lista.map(linha)), el('div', { className: 'titulo' }, el('small', { className: 'cinza' }, t('blocosUnidos')), p.pilula(t('blocosTirarTodos'), () => tirar(lista), 'pequena'))] : [])),
      el('button', { type: 'button', id: 'escolhidos', className: 'pilula', ariaExpanded: String(aberta), onclick: () => { aberta = !aberta; p.redesenharItens(); } },
        icone('blocos'), el('span', {}, t(lista.length > 1 ? 'blocosEscolhidos' : 'blocoEscolhido', { n: lista.length })), icone('acima')))];
  };

  return {
    base,
    topo: () => [
      el('p', { className: 'cinza' }, t(editando ? 'blocosEditarDica' : 'blocosDica')),
      el('div', { className: 'acoes' }, p.pilula(t('blocoNovo'), () => editar({ id: null, nome: '', texto: '', grupo: 'estilo' }), '', 'adicionar-conta'),
        el('button', { type: 'button', className: 'pilula', ariaPressed: String(editando), onclick: () => { editando = !editando; p.redesenhar(); } }, ...(editando ? [] : [icone('editar')]), t(editando ? 'concluir' : 'editar'))),
      el('div', { className: 'busca-e-alternar' }, p.caixaBusca(), el('div', { className: 'alternar', role: 'group' }, alternar('ver-miniaturas', 'verMiniaturas', 'sim'), alternar('ver-nomes', 'verNomes', 'nao')))],
    itens: () => {
      const blocos = p.dados().blocos.filter((b) => p.contem([t('grupo_' + b.grupo), b.nome, textoDe(b)].join('\n')));
      const grupos = gruposAgora().map((g) => [g, blocos.filter((b) => b.grupo === g)]).filter(([, l]) => l.length);
      return grupos.length ? grupos.map(([g, l]) => el('section', { className: 'grupo', ariaLabel: t('grupo_' + g) }, el('h2', {}, t('grupo_' + g)), el('div', { className: comImagens() ? 'fichas em-grade' : 'fichas' }, ...l.map(ficha)))) : [p.vazio(p.dados().blocos.length ? 'vazioBusca' : 'vazioBlocos')];
    },
    pe: () => (editando ? [p.pilula(t('blocosRepor'), () => chamar('blocos_repor'), '', 'recomecar')] : []),
    sair: () => { editando = false; },
  };
};
