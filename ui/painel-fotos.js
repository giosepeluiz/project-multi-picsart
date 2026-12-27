// Aba Fotos: últimas cópias (só na memória) e fotos com etiqueta (só neste PC).
import { el, icone } from './comum.js';

const CORES = ['#24C7C2', '#FFB340', '#FF6B6B', '#42C6FF', '#A78BFA', '#FF47FF', '#8BD450', '#B3B3B3'];
const comCor = (e, cor) => { e.style.setProperty('--cor', CORES[cor]); return e; };
const ponto = (cor) => comCor(el('span', { className: 'ponto', ariaHidden: 'true' }), cor);

/** `p` são as peças e os dados do painel. */
export const abaFotos = (p) => {
  const { t, chamar } = p;
  let lista = [], contagem = {}, temMais = false, filtro = null, pedido = 0;

  const carregar = async (mais = false) => {
    const este = ++pedido;
    const r = await p.ler('fotos', { etiqueta: filtro, antes: mais ? lista.at(-1)?.id : null });
    if (!r || este !== pedido) return; // chegou depois de outro pedido
    lista = mais ? [...lista, ...r.fotos] : r.fotos;
    contagem = r.contagem;
    temMais = r.tem_mais;
    p.redesenhar();
  };
  const miniatura = (src, nome, onclick, ...sobre) => {
    const b = el('button', { type: 'button', className: 'miniatura', title: nome, ariaLabel: nome, onclick }, icone('fotos'), ...sobre);
    if (src) {
      const img = el('img', { alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
      img.onload = () => b.classList.add('pronta');
      img.onerror = () => img.remove(); // o site apagou ou a internet caiu: fica o desenho
      img.src = src;
      b.prepend(img);
    }
    return b;
  };

  const marcaDeVideo = (f) => (f.video ? [el('span', { className: 'e-video', title: t('video') }, icone('reproduzir'))] : []);

  // ---------- Etiquetas ----------
  const editar = (e, foto = null) => p.abrirForm(() => {
    let cor = e.cor, certeza = false;
    const nome = el('input', { value: e.nome, maxLength: 40, required: true });
    const cores = el('div', { className: 'cores', role: 'radiogroup', ariaLabel: t('cor') }, ...CORES.map((_, i) => comCor(el('input', { type: 'radio', name: 'cor', checked: i === cor, ariaLabel: `${t('cor')} ${i + 1}`, onchange: () => { cor = i; } }), i)));
    const n = contagem[e.id] || 0;
    const apagar = p.pilula(t('excluir'), async () => {
      // As fotos perdem a etiqueta em todas as contas: pede confirmação no próprio botão.
      if (!certeza) { certeza = true; apagar.textContent = t('excluirMesmo'); p.recado(t('etiquetaExcluirDica', { n })); return; }
      if (await chamar('etiqueta_excluir', { id: e.id }) !== undefined) { if (filtro === e.id) filtro = null; p.fecharForm(); }
    }, 'perigo');
    return [el('form', { onsubmit: async (ev) => {
      ev.preventDefault();
      if (await chamar('etiqueta_salvar', { etiqueta: { id: e.id, nome: nome.value, cor }, foto }) !== undefined) p.fecharForm();
    } },
      p.campo(t('nome'), nome, foto ? t('etiquetaDaFoto') : t('etiquetaDica')), el('div', { className: 'campo' }, el('span', {}, t('cor')), cores),
      el('div', { className: 'acoes' }, el('button', { type: 'submit', className: 'pilula destaque' }, t('salvar')), p.pilula(t('cancelar'), p.fecharForm), ...(e.id ? [apagar] : [])))];
  });
  /** A primeira cor ainda sem uso. */
  const corLivre = () => { const usadas = p.dados().etiquetas.map((e) => e.cor); return Math.max(0, CORES.findIndex((_, i) => !usadas.includes(i))); };
  const nova = (foto) => editar({ id: null, nome: '', cor: corLivre() }, foto);

  // ---------- Uma foto ----------
  const abrir = (f) => p.abrirForm(() => {
    const acao = (nome, desenho, classe, texto = 'acao_' + nome) => p.pilula(t(texto), () => chamar('foto_acao', { id: f.id, acao: nome }), classe, desenho);
    const fichas = p.dados().etiquetas.map((e) => el('button', { type: 'button', className: 'ficha etiqueta', ariaPressed: String(f.etiquetas.includes(e.id)), onclick: async (ev) => {
      const b = ev.currentTarget, sim = b.ariaPressed !== 'true';
      if (await chamar('foto_etiqueta', { id: f.id, etiqueta: e.id, marcada: sim }) === undefined) return;
      f.etiquetas = sim ? [...f.etiquetas, e.id] : f.etiquetas.filter((x) => x !== e.id);
      b.ariaPressed = String(sim);
      if (!f.etiquetas.length) { p.fecharForm(); p.recado(t('fotoSaiu')); }
    } }, ponto(e.cor), e.nome));
    const imagem = miniatura(f.previa, f.nome, () => chamar('foto_acao', { id: f.id, acao: f.video ? 'baixar' : 'ver' }), ...marcaDeVideo(f));
    imagem.classList.add('grande');
    return [el('div', { className: 'topo' }, el('button', { type: 'button', className: 'pilula voltar', onclick: p.fecharForm }, icone('voltar'), t('voltar')), imagem,
      el('p', {}, el('b', {}, f.nome), el('br'), el('small', { className: 'cinza' }, t('etiquetadaEm', { data: p.data(f.criado_em) }))),
      el('div', { className: 'acoes' }, ...(f.video ? [acao('baixar', 'baixar-original', 'destaque', 'baixarOriginal')] : [acao('copiar', 'copiar', 'destaque'), acao('ver', 'zoom-mais'), acao('baixar', 'baixar-original')])),
      el('div', { className: 'fichas', role: 'group', ariaLabel: t('etiquetas') }, ...fichas))];
  });

  // ---------- Últimas cópias ----------
  const copias = () => {
    const c = p.dados().copias;
    if (!c.length) return [];
    return [el('section', { className: 'copias', ariaLabel: t('copias') }, el('div', { className: 'titulo' }, el('h2', {}, t('copias')), p.pilula(t('copiasLimpar'), () => chamar('copias_limpar'), 'pequena')),
      el('div', { className: 'tira' }, ...c.map((x) => miniatura(x.previa, t('copiarDeNovo', x), async () => { const m = await chamar('copia_repetir', { id: x.id }); if (m) p.recado(t('copiadaDeNovo', m)); }))),
      el('small', { className: 'cinza' }, t('copiasDica')))];
  };

  return {
    topo: () => {
      const todas = p.dados().etiquetas;
      if (filtro && !todas.some((e) => e.id === filtro)) filtro = null;
      const ficha = (id, ...dentro) => el('button', { type: 'button', className: 'ficha etiqueta', ariaPressed: String(filtro === id), onclick: () => { filtro = id; carregar(); } }, ...dentro);
      const escolhida = todas.find((e) => e.id === filtro);
      return [...copias(), el('h2', {}, t('etiquetas')),
        el('div', { className: 'fichas' }, ficha(null, t('todas')), ...todas.map((e) => ficha(e.id, ponto(e.cor), el('span', {}, e.nome), ...(contagem[e.id] ? [el('small', {}, contagem[e.id])] : []))),
          p.soIcone('adicionar-conta', t('etiquetaNova'), () => nova(null)), ...(escolhida ? [p.soIcone('editar', t('etiquetaEditar', { nome: escolhida.nome }), () => editar(escolhida))] : []))];
    },
    itens: () => {
      if (!lista.length) return [p.vazio(filtro ? 'vazioEtiqueta' : 'vazioFotos')];
      const cor = new Map(p.dados().etiquetas.map((e) => [e.id, e.cor]));
      return [el('div', { className: 'grade' }, ...lista.map((f) => miniatura(f.previa, f.nome, () => abrir(f), ...marcaDeVideo(f), el('span', { className: 'pontos' }, ...f.etiquetas.filter((i) => cor.has(i)).map((i) => ponto(cor.get(i))))))),
        ...(temMais ? [p.pilula(t('carregarMais'), () => carregar(true))] : [])];
    },
    pe: () => [],
    entrar: () => carregar(),
    sair: () => { filtro = null; lista = []; },
    mudaram: () => carregar(),
    nova,
  };
};
