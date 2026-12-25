// Aba Blocos: trechos de estilo, luz e câmera que entram e saem do texto com um clique.
import { acharBloco } from './blocos.js';
import { el } from './comum.js';

const GRUPOS = ['estilo', 'luz', 'camera', 'outros'];

/** `p` são as peças e os dados do painel. */
export const abaBlocos = (p) => {
  const { t, chamar } = p;
  let editando = false;
  let conferir = 0;
  // Fora do modo Imagem o app não acompanha o texto: nenhum bloco aparece marcado.
  const texto = () => (p.dados().ultima?.modo === 'image' ? p.dados().ultima.texto : '');

  const editar = (b) => p.abrirForm(() => {
    const nome = el('input', { value: b.nome, maxLength: 40, required: true });
    const trecho = el('textarea', { value: b.texto, rows: 3, maxLength: 300, required: true });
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
        ...(b.id ? [p.pilula(t('excluir'), excluir, 'perigo')] : [])))];
  });

  const ficha = (b) => {
    const dentro = !editando && acharBloco(texto(), b.texto) >= 0;
    return el('button', { type: 'button', className: 'ficha', title: b.texto, ariaPressed: String(dentro), onclick: async (e) => {
      if (editando) { editar(b); return; }
      // Marca na hora e confere depois, com o texto que o site aceitou.
      e.currentTarget.ariaPressed = String(!dentro);
      clearTimeout(conferir);
      await chamar('bloco_usar', { id: b.id });
      conferir = setTimeout(p.redesenhar, 1500);
    } }, b.nome);
  };

  return {
    topo: () => [
      el('p', { className: 'cinza' }, t(editando ? 'blocosEditarDica' : 'blocosDica')),
      el('div', { className: 'acoes' }, p.pilula(t('blocoNovo'), () => editar({ id: null, nome: '', texto: '', grupo: 'estilo' })),
        el('button', { type: 'button', className: 'pilula', ariaPressed: String(editando), onclick: () => { editando = !editando; p.redesenhar(); } }, t(editando ? 'concluir' : 'editar')))],
    itens: () => {
      const blocos = p.dados().blocos;
      const grupos = GRUPOS.map((g) => [g, blocos.filter((b) => b.grupo === g)]).filter(([, l]) => l.length);
      return grupos.length ? grupos.map(([g, l]) => el('section', { className: 'grupo', ariaLabel: t('grupo_' + g) }, el('h2', {}, t('grupo_' + g)), el('div', { className: 'fichas' }, ...l.map(ficha)))) : [p.vazio('vazioBlocos')];
    },
    pe: () => (editando ? [p.pilula(t('blocosRepor'), () => chamar('blocos_repor'))] : []),
    sair: () => { editando = false; },
  };
};
