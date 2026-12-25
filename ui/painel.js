// Painel lateral: prompts, perfis e histórico da conta aberta.
import { $, aoMudarSistema, aparencia, el, icone, idiomaEmUso, invocar, traduzir } from './comum.js';

const ABAS = ['prompts', 'perfis', 'historico'];
let d = await invocar('painel');
let aba = 'prompts';
let busca = '';
let categoria = '';
let formulario = null;      // função que desenha a edição aberta, no lugar da lista
let usando = null;          // prompt à espera dos valores ou da escolha entre substituir e juntar
let confirmaLimpar = false;
let feitos = [];            // histórico já carregado
let temMais = false;
let pendente = null;        // exclusão que ainda dá para desfazer

const t = (chave, v) => traduzir(idiomaEmUso(d.idioma), 'painel', chave, v);
const recado = (...partes) => $('#recado').replaceChildren(...partes);
const chamar = async (comando, args = {}) => {
  recado();
  try { return await invocar(comando, { conta: d.conta, ...args }); } catch (e) { recado(t('erro_' + e) || t('erro_interno')); return undefined; }
};

// ---------- Peças ----------
const pilula = (texto, onclick, classe = '') => el('button', { type: 'button', className: 'pilula ' + classe, onclick }, texto);
const soIcone = (desenho, dica, onclick, extra = {}) => el('button', { type: 'button', className: 'icone', title: dica, ariaLabel: dica, onclick, ...extra }, icone(desenho));
const campo = (rotulo, entrada, dica) => el('label', { className: 'campo' }, el('span', {}, rotulo), entrada, ...(dica ? [el('small', {}, dica)] : []));
const resumo = (c) => [c.modelo_nome || c.modelo, ...Object.entries(c.opcoes).filter(([k, v]) => k !== 'task' || v !== 'auto').map(([, v]) => v), ...(c.quantidade > 1 ? [`${c.quantidade}×`] : [])].join(' · ');
const nomeConta = (c) => c.apelido || c.nome || t('conta', { n: c.id });
const contem = (s) => s.toLowerCase().includes(busca.trim().toLowerCase());
const vazio = (chave) => el('p', { className: 'cinza vazio' }, t(chave));
const camposDe = (texto) => [...new Set([...texto.matchAll(/\[([^[\]\n]{1,60})\]/g)].map((m) => m[1].trim()).filter(Boolean))];

const caixaBusca = () => el('input', { id: 'busca', type: 'search', placeholder: t('buscar'), ariaLabel: t('buscar'), value: busca, oninput: (e) => { busca = e.target.value; if (aba === 'historico') carregar(); else desenharItens(); } });
const abrirForm = (f) => { formulario = f; usando = null; recado(); desenhar(); $('#lista').scrollTop = 0; $('#lista input, #lista textarea')?.focus(); };
const fecharForm = () => { formulario = null; desenhar(); };

// ---------- Excluir com desfazer ----------
const confirmarPendente = async () => {
  if (!pendente) return;
  const p = pendente;
  pendente = null;
  clearTimeout(p.relogio);
  recado();
  await invocar('item_excluir', { conta: p.conta, tipo: p.tipo, id: p.id }).catch(() => recado(t('erro_interno')));
};
const excluir = async (tipo, item, nome) => {
  await confirmarPendente();
  pendente = { tipo, id: item.id, conta: d.conta, relogio: setTimeout(confirmarPendente, 6000) };
  fecharForm();
  recado(t('excluido', { nome }), pilula(t('desfazer'), () => { clearTimeout(pendente?.relogio); pendente = null; recado(); desenhar(); }));
};
const visiveis = (tipo) => d[tipo].filter((x) => !(pendente?.tipo === tipo && pendente.id === x.id && pendente.conta === d.conta));

/** Duplicar, mover, copiar para outra conta e excluir: igual para perfis e prompts. */
const acoes = (tipo, item, nome) => {
  const ids = d[tipo].map((x) => x.id);
  const i = ids.indexOf(item.id);
  const mover = (passo) => { const j = i + passo; [ids[i], ids[j]] = [ids[j], ids[i]]; chamar('item_ordenar', { tipo, ids }).then(fecharForm); };
  const outras = d.contas.filter((c) => c.id !== d.conta);
  // Favoritos ficam sempre acima: só troca de lugar com um do mesmo grupo.
  const podeTrocar = (j) => !!d[tipo][j] && d[tipo][j].favorito === item.favorito;
  const seta = (sinal, dica, passo) => el('button', { type: 'button', className: 'pilula', title: t(dica), ariaLabel: t(dica), disabled: !podeTrocar(i + passo), onclick: () => mover(passo) }, sinal);
  return el('div', { className: 'acoes' },
    pilula(t('duplicar'), async () => {
      const copia = { ...item, id: null, [tipo === 'perfis' ? 'nome' : 'titulo']: t('copia', { nome }) };
      if (await chamar(tipo === 'perfis' ? 'perfil_salvar' : 'prompt_salvar', tipo === 'perfis' ? { perfil: copia } : { prompt: copia }) !== undefined) fecharForm();
    }),
    seta('↑', 'subir', -1), seta('↓', 'descer', 1),
    ...(outras.length ? [copiarPara(tipo, () => [item.id], outras)] : []),
    pilula(t('excluir'), () => excluir(tipo, item, nome), 'perigo'),
  );
};
const copiarPara = (tipo, ids, outras) => el('select', { ariaLabel: t('copiarPara'), onchange: async (e) => {
  const para = Number(e.target.value);
  e.target.value = '';
  if (para && await chamar('item_copiar', { tipo, ids: ids(), para }) !== undefined) recado(t('copiadoPara', { nome: nomeConta(d.contas.find((c) => c.id === para)) }));
} }, el('option', { value: '' }, t('copiarPara')), ...outras.map((c) => el('option', { value: c.id }, nomeConta(c))));

// ---------- Prompts ----------
const aplicarPrompt = async (p, valores, como) => { if (await chamar('prompt_usar', { id: p.id, valores, como }) !== undefined) { usando = null; desenharItens(); } };
const usarPrompt = (p) => {
  const campos = camposDe(p.texto);
  const temTexto = !!d.ultima?.texto.trim();
  if (!campos.length && !temTexto) { aplicarPrompt(p, [], 'substituir'); return; }
  usando = usando?.id === p.id ? null : { id: p.id, campos, temTexto };
  desenharItens();
  $('.uso-aberto input, .uso-aberto button')?.focus();
};
const pedirValores = (p) => {
  let como = 'substituir';
  const entradas = usando.campos.map((c, i) => {
    const antes = p.valores[c] || [];
    return [c, el('input', { value: antes[0] || '', maxLength: 500, list: 'v' + i, autocomplete: 'off' }), el('datalist', { id: 'v' + i }, ...antes.map((v) => el('option', { value: v })))];
  });
  const enviar = (texto, modo, classe) => el('button', { type: 'submit', className: 'pilula ' + classe, onclick: () => { como = modo; } }, texto);
  return el('form', { className: 'uso-aberto', onsubmit: (e) => {
    e.preventDefault();
    aplicarPrompt(p, entradas.map(([c, i]) => [c, i.value.trim()]).filter(([, v]) => v), como);
  } },
    ...entradas.map(([c, i, lista]) => campo(c, el('span', { className: 'com-lista' }, i, lista))),
    ...(usando.temTexto ? [el('p', { className: 'cinza' }, t('temTexto'))] : []),
    el('div', { className: 'acoes' },
      ...(usando.temTexto ? [enviar(t('substituir'), 'substituir', 'destaque'), enviar(t('juntar'), 'juntar', '')] : [enviar(t('usar'), 'substituir', 'destaque')]),
      pilula(t('cancelar'), () => { usando = null; desenharItens(); })));
};
const editarPrompt = (p) => abrirForm(() => {
  const titulo = el('input', { value: p.titulo || '', maxLength: 80, required: true });
  const texto = el('textarea', { value: p.texto || '', rows: 9, maxLength: 20000, required: true });
  const perfil = el('select', {}, el('option', { value: '' }, t('semPerfil')), ...d.perfis.map((x) => el('option', { value: x.id, selected: x.id === p.perfil_id }, x.nome)));
  const cat = el('input', { value: p.categoria || '', maxLength: 40, list: 'lista-categorias' });
  const lista = el('datalist', { id: 'lista-categorias' }, ...categorias().map((c) => el('option', { value: c })));
  return [el('form', { onsubmit: async (e) => {
    e.preventDefault();
    const prompt = { ...p, titulo: titulo.value, texto: texto.value, perfil_id: Number(perfil.value) || null, categoria: cat.value || null };
    if (await chamar('prompt_salvar', { prompt }) !== undefined) { aba = 'prompts'; fecharForm(); }
  } },
    campo(t('nome'), titulo), campo(t('texto'), texto, t('textoDica')), campo(t('perfilLigado'), perfil), campo(t('categoria'), el('span', { className: 'com-lista' }, cat, lista)),
    el('div', { className: 'acoes' }, el('button', { type: 'submit', className: 'pilula destaque' }, t('salvar')), pilula(t('cancelar'), fecharForm))),
  ...(p.id ? [el('hr'), acoes('prompts', p, p.titulo)] : [])];
});
const categorias = () => [...new Set(d.prompts.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const cartaoPrompt = (p) => {
  const perfil = d.perfis.find((x) => x.id === p.perfil_id)?.nome;
  const rodape = [perfil, p.categoria].filter(Boolean).join(' · ');
  const trocarFavorito = () => chamar('prompt_salvar', { prompt: { ...p, favorito: !p.favorito } });
  return el('article', { className: 'cartao' },
    el('button', { className: 'uso', onclick: () => usarPrompt(p) }, el('b', {}, p.titulo), el('span', { className: 'trecho' }, p.texto), ...(rodape ? [el('small', {}, rodape)] : [])),
    el('div', { className: 'lado' }, soIcone('editar', t('editar'), () => editarPrompt(p)),
      soIcone('estrela', p.favorito ? t('desfavoritar') : t('favoritar'), trocarFavorito, { ariaPressed: String(p.favorito) })),
    ...(usando?.id === p.id ? [pedirValores(p)] : []));
};

// ---------- Perfis ----------
const editarPerfil = (p) => abrirForm(() => {
  let config = p;
  const nome = el('input', { value: p.nome || '', maxLength: 60, required: true });
  const mostra = el('p', { className: 'cinza' }, resumo(config));
  return [el('form', { onsubmit: async (e) => {
    e.preventDefault();
    const { modo, modelo, modelo_nome, opcoes, quantidade } = config;
    if (await chamar('perfil_salvar', { perfil: { id: p.id ?? null, nome: nome.value, modo, modelo, modelo_nome, opcoes, quantidade } }) !== undefined) { aba = 'perfis'; fecharForm(); }
  } },
    campo(t('nome'), nome), el('div', { className: 'campo' }, el('span', {}, t('configuracao')), mostra),
    ...(p.id && atual() ? [pilula(t('trocarPelaAtual'), () => { config = atual(); mostra.textContent = resumo(config); })] : []),
    el('div', { className: 'acoes' }, el('button', { type: 'submit', className: 'pilula destaque' }, t('salvar')), pilula(t('cancelar'), fecharForm))),
  ...(p.id ? [el('hr'), acoes('perfis', p, p.nome)] : [])];
});
const atual = () => (d.ultima?.modo === 'image' ? d.ultima : null);
const novoPerfil = () => { const a = atual(); if (a) editarPerfil({ ...a, id: null, nome: '' }); else { aba = 'perfis'; fecharForm(); recado(t('semAtual')); } };
const cartaoPerfil = (p) => el('article', { className: 'cartao' },
  el('button', { className: 'uso', ariaPressed: String(p.id === d.ultima?.perfil_id), onclick: () => chamar('perfil_usar', { id: p.id }) }, el('b', {}, p.nome), el('span', { className: 'trecho' }, resumo(p))),
  el('div', { className: 'lado' }, soIcone('editar', t('editar'), () => editarPerfil(p))));

// ---------- Histórico ----------
let pedido = 0;
const carregar = async (mais = false) => {
  const este = ++pedido;
  const novos = await chamar('historico', { busca, antes: mais ? feitos.at(-1)?.id : null });
  if (!novos || este !== pedido) return; // chegou depois de outra busca
  feitos = mais ? [...feitos, ...novos] : novos;
  temMais = novos.length === 100;
  if (aba === 'historico') desenharItens();
};
const cartaoFeito = (f) => el('article', { className: 'cartao' },
  el('button', { className: 'uso', onclick: () => chamar('historico_usar', { id: f.id }) },
    el('span', { className: 'trecho tres' }, f.texto), el('small', {}, `${new Date(f.criado_em).toLocaleString(idiomaEmUso(d.idioma), { dateStyle: 'short', timeStyle: 'short' })} · ${resumo(f)}`)),
  el('div', { className: 'lado' }, soIcone('salvar-atual', t('salvarPrompt'), () => editarPrompt({ texto: f.texto, titulo: f.texto.trim().slice(0, 40), favorito: false, valores: {} }))));

// ---------- Desenho ----------
const itens = {
  prompts: () => {
    const l = visiveis('prompts').filter((p) => (!categoria || p.categoria === categoria) && contem([p.titulo, p.texto, p.categoria].join('\n')));
    return l.length ? l.map(cartaoPrompt) : [vazio(d.prompts.length ? 'vazioBusca' : 'vazioPrompts')];
  },
  perfis: () => { const l = visiveis('perfis'); return l.length ? l.map(cartaoPerfil) : [vazio('vazioPerfis')]; },
  historico: () => [...(feitos.length ? feitos.map(cartaoFeito) : [vazio(busca ? 'vazioBusca' : 'vazioHistorico')]), ...(temMais ? [pilula(t('carregarMais'), () => carregar(true))] : [])],
};
const topo = {
  prompts: () => {
    if (!categorias().includes(categoria)) categoria = '';
    const ficha = (c, nome) => el('button', { className: 'ficha', ariaPressed: String(c === categoria), onclick: () => { categoria = c; desenhar(); } }, nome);
    return [pilula(t('novoPrompt'), () => editarPrompt({ texto: d.ultima?.texto || '', perfil_id: d.ultima?.perfil_id, favorito: false, valores: {} })),
      caixaBusca(), ...(categorias().length ? [el('div', { className: 'fichas' }, ficha('', t('todas')), ...categorias().map((c) => ficha(c, c)))] : [])];
  },
  perfis: () => [pilula(t('salvarAtual'), novoPerfil),
    campo(t('aoAbrir'), el('select', { id: 'inicio', onchange: (e) => chamar('inicio_definir', { perfil: Number(e.target.value) || null }) },
      el('option', { value: '' }, t('ultimaUsada')), ...d.perfis.map((p) => el('option', { value: p.id, selected: p.id === d.inicio }, t('semprePerfil', { nome: p.nome })))))],
  historico: () => [caixaBusca()],
};
const pe = {
  prompts: () => (d.contas.length > 1 && d.prompts.length ? [copiarTodos('prompts')] : []),
  perfis: () => [...(d.contas.length > 1 && d.perfis.length ? [copiarTodos('perfis')] : []), pilula(t('reporFabrica'), () => chamar('repor_fabrica'))],
  historico: () => (!feitos.length ? [] : confirmaLimpar
    ? [el('p', { className: 'cinza' }, t('confirmaLimpar')), pilula(t('limpar'), async () => { confirmaLimpar = false; await chamar('historico_limpar'); carregar(); }, 'perigo'), pilula(t('cancelar'), () => { confirmaLimpar = false; desenharItens(); })]
    : [pilula(t('limparHistorico'), () => { confirmaLimpar = true; desenharItens(); })]),
};
const copiarTodos = (tipo) => { const s = copiarPara(tipo, () => d[tipo].map((x) => x.id), d.contas.filter((c) => c.id !== d.conta)); s.options[0].textContent = s.ariaLabel = t('copiarTodos'); return s; };

const desenharItens = () => {
  $('#itens')?.replaceChildren(...itens[aba]());
  $('#pe')?.replaceChildren(...pe[aba]());
};
const desenhar = () => {
  aparencia(d);
  $('#fechar').title = $('#fechar').ariaLabel = t('fechar');
  $('#abas').replaceChildren(...ABAS.map((a) => el('button', { role: 'tab', ariaSelected: String(a === aba), onclick: () => irPara(a) }, t(a))));
  if (formulario) { $('#lista').replaceChildren(...formulario()); return; }
  $('#lista').replaceChildren(el('div', { className: 'topo' }, ...topo[aba]()), el('div', { id: 'itens' }), el('div', { id: 'pe', className: 'acoes' }));
  desenharItens();
};
const irPara = (a) => {
  aba = a; formulario = null; usando = null; confirmaLimpar = false; busca = '';
  if (!pendente) recado();
  desenhar();
  if (a === 'historico') carregar();
};

// ---------- O que o app chama ----------
window.abrirAba = (a) => { if (a === 'novo-perfil') novoPerfil(); else { irPara(a); $('#busca')?.focus(); } };
window.historicoMudou = () => { if (aba === 'historico' && !formulario) carregar(); };
window.atualizar = (novo) => {
  const antes = d;
  d = novo;
  if (antes.conta !== d.conta) { irPara(aba); return; }
  // O texto do site muda a cada tecla: só redesenha se mudou algo que aparece aqui.
  const aparece = (x) => JSON.stringify([x.perfis, x.prompts, x.contas, x.inicio, x.ultima?.perfil_id, x.tema, x.fonte, x.idioma]);
  if (formulario || aparece(antes) === aparece(d)) return;
  const foco = document.activeElement?.id;
  desenhar();
  if (foco) document.getElementById(foco)?.focus();
};

const fechar = async () => { await confirmarPendente(); usando = null; formulario = null; await chamar('lateral', { aba: null }); };
$('#fechar').onclick = fechar;
document.querySelectorAll('[data-icone]').forEach((i) => i.style.setProperty('--i', `url(icones/${i.dataset.icone}.svg)`));
aoMudarSistema(() => aparencia(d));
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  const usos = [...document.querySelectorAll('.uso')];
  const i = usos.indexOf(document.activeElement);
  if (e.key === 'Escape') { if (formulario) fecharForm(); else if (usando) { usando = null; desenharItens(); } else fechar(); }
  if (e.ctrlKey && !e.shiftKey && !e.altKey && /^Digit[1-5]$/.test(e.code)) { const id = Number(e.code.at(-1)); e.preventDefault(); if (d.contas.some((c) => c.id === id)) invocar('painel_conta', { id }); }
  if (e.key === 'Enter' && e.target.id === 'busca') usos[0]?.click();
  if (['ArrowDown', 'ArrowUp'].includes(e.key) && (i >= 0 || e.target.id === 'busca')) {
    e.preventDefault();
    const j = i + (e.key === 'ArrowDown' ? 1 : -1);
    (j < 0 ? $('#busca') : usos[Math.min(j, usos.length - 1)])?.focus();
  }
});
window.abrirAba(location.hash.slice(1) || 'prompts');
