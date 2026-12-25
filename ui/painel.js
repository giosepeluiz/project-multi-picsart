// Painel lateral: prompts, blocos, perfis, fotos e histórico da conta aberta.
import { $, aoMudarSistema, aparencia, el, icone, idiomaEmUso, invocar, traduzir } from './comum.js';
import { abaBlocos } from './painel-blocos.js';
import { abaFotos } from './painel-fotos.js';

const ABAS = ['prompts', 'blocos', 'perfis', 'fotos', 'historico'];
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
/** Texto com os campos `[assim]` marcados. */
const comCampos = (texto) => texto.split(/(\[[^[\]\n]{1,60}\])/).map((p, i) => (i % 2 && p.slice(1, -1).trim() ? el('mark', {}, p.slice(1, -1).trim()) : p));
const nomeDeCampo = (s) => s.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
const camposDe = (texto) => [...new Set([...texto.matchAll(/\[([^[\]\n]{1,60})\]/g)].map((m) => m[1].trim()).filter(Boolean))];

const caixaBusca = () => el('input', { id: 'busca', type: 'search', placeholder: t('buscar'), ariaLabel: t('buscar'), value: busca, oninput: (e) => { busca = e.target.value; if (aba === 'historico') carregar(); else desenharItens(); } });
const abrirForm = (f) => { formulario = f; usando = null; recado(); desenhar(); $('#lista').scrollTop = 0; $('#lista input, #lista textarea')?.focus(); };
const fecharForm = () => { formulario = null; desenhar(); if (aba === 'fotos') fotos.entrar(); };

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
    return [c, el('input', { value: antes[0] || '', placeholder: c, maxLength: 500, onfocus: (e) => e.target.select(), list: 'v' + i, autocomplete: 'off' }), el('datalist', { id: 'v' + i }, ...antes.map((v) => el('option', { value: v })))];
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
const umaLinha = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 40);
/** `config` vem de uma foto: vira um perfil novo junto com o prompt, se nenhum salvo for igual. */
const editarPrompt = (p, config = null) => abrirForm(() => {
  const titulo = el('input', { value: p.titulo || '', maxLength: 80, required: true });
  const texto = el('textarea', { value: p.texto || '', rows: 9, maxLength: 20000, required: true });
  // Campos para completar: qualquer trecho vira `[campo]`, e o texto que estava lá fica como valor inicial.
  const valores = structuredClone(p.valores || {});
  const campos = el('div', { className: 'topo' });
  const escrever = (ini, fim, novo) => { texto.focus(); texto.setSelectionRange(ini, fim); document.execCommand('insertText', false, novo); }; // aceita Ctrl+Z
  /** Troca um campo em todo o texto: por outro nome ou de volta para texto comum. */
  const trocar = (nome, novo) => {
    const s = texto.value.replace(/\[([^[\]\n]{1,60})\]/g, (tudo, c) => (c.trim() === nome ? novo : tudo));
    if (s !== texto.value) escrever(0, texto.value.length, s);
    desenharCampos(true);
  };
  const criarCampo = () => {
    const [ini, fim] = [texto.selectionStart, texto.selectionEnd], parte = texto.value.slice(ini, fim);
    const nome = nomeDeCampo(parte);
    if (!nome) { // nada selecionado: entra um campo novo, com o nome pronto para trocar
      const modelo = t('campoNovo');
      escrever(ini, fim, `[${modelo}]`);
      desenharCampos(true);
      campos.querySelector('.do-campo:last-child input')?.select();
      return;
    }
    // Os espaços das pontas ficam fora do campo.
    escrever(ini, fim, parte.match(/^\s*/)[0] + `[${nome}]` + parte.match(/\s*$/)[0]);
    const antes = parte.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 500);
    valores[nome] = [antes, ...(valores[nome] || []).filter((v) => v !== antes)].slice(0, 10);
    desenharCampos(true);
    [...campos.children].find((x) => x.dataset?.nome === nome)?.querySelector('input').select();
  };
  let desenhados = null;
  const desenharCampos = (forcar) => {
    const nomes = camposDe(texto.value);
    if (!forcar && JSON.stringify(nomes) === desenhados) return;
    desenhados = JSON.stringify(nomes);
    campos.hidden = !nomes.length;
    campos.replaceChildren(...nomes.map((nome) => {
      const semEnviar = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
      const rotulo = el('input', { value: nome, maxLength: 60, onkeydown: semEnviar, onchange: (e) => {
        const novo = nomeDeCampo(e.target.value);
        if (!novo || novo === nome) { e.target.value = nome; return; }
        valores[novo] ??= valores[nome]; delete valores[nome];
        trocar(nome, `[${novo}]`);
      } });
      const inicial = el('input', { value: valores[nome]?.[0] || '', placeholder: t('campoVazio'), maxLength: 500, onkeydown: semEnviar, oninput: (e) => {
        const v = e.target.value.trim(), resto = (p.valores?.[nome] || []).filter((x) => x !== v);
        valores[nome] = v ? [v, ...resto].slice(0, 10) : [];
      } });
      return el('div', { className: 'do-campo', 'data-nome': nome }, campo(t('campoNome'), rotulo), campo(t('campoInicial'), inicial),
        soIcone('fechar', t('campoDesfazer'), () => trocar(nome, valores[nome]?.[0] || nome)));
    }));
  };
  texto.addEventListener('input', () => desenharCampos());
  const criar = el('button', { type: 'button', className: 'pilula criar-campo', onmousedown: (e) => e.preventDefault(), onclick: criarCampo }, icone('campo'), t('campoCriar'));
  desenharCampos();
  const perfil = el('select', {}, ...(config ? [el('option', { value: 'novo', selected: true }, t('perfilNovo', { nome: resumo(config) }))] : []), el('option', { value: '' }, t('semPerfil')), ...d.perfis.map((x) => el('option', { value: x.id, selected: x.id === p.perfil_id }, x.nome)));
  const cat = el('input', { value: p.categoria || '', maxLength: 40, list: 'lista-categorias' });
  const lista = el('datalist', { id: 'lista-categorias' }, ...categorias().map((c) => el('option', { value: c })));
  return [el('form', { onsubmit: async (e) => {
    e.preventDefault();
    if (perfil.value === 'novo') {
      const id = await chamar('perfil_salvar', { perfil: { ...config, id: null, nome: resumo(config).slice(0, 60) } });
      if (id === undefined) return;
      p = { ...p, perfil_id: id }; config = null; // se o prompt falhar, não cria o perfil de novo
      perfil.options[0].value = id;
    }
    const usados = camposDe(texto.value);
    const prompt = { ...p, valores: Object.fromEntries(Object.entries(valores).filter(([k, v]) => usados.includes(k) && v?.length)), titulo: titulo.value, texto: texto.value, perfil_id: Number(perfil.value) || null, categoria: cat.value || null };
    if (await chamar('prompt_salvar', { prompt }) !== undefined) { aba = 'prompts'; fecharForm(); }
  } },
    campo(t('nome'), titulo), campo(t('texto'), texto, t('textoDica')), criar, campos, campo(t('perfilLigado'), perfil), campo(t('categoria'), el('span', { className: 'com-lista' }, cat, lista)),
    el('div', { className: 'acoes' }, el('button', { type: 'submit', className: 'pilula destaque' }, t('salvar')), pilula(t('cancelar'), fecharForm))),
  ...(p.id ? [el('hr'), acoes('prompts', p, p.titulo)] : [])];
});
const categorias = () => [...new Set(d.prompts.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const cartaoPrompt = (p) => {
  const perfil = d.perfis.find((x) => x.id === p.perfil_id)?.nome;
  const rodape = [perfil, p.categoria].filter(Boolean).join(' · ');
  const trocarFavorito = () => chamar('prompt_salvar', { prompt: { ...p, favorito: !p.favorito } });
  return el('article', { className: 'cartao' },
    el('button', { className: 'uso', onclick: () => usarPrompt(p) }, el('b', {}, p.titulo), el('span', { className: 'trecho' }, ...comCampos(p.texto)), ...(rodape ? [el('small', {}, rodape)] : [])),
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
    el('span', { className: 'trecho tres' }, f.texto), el('small', {}, `${data(f.criado_em)} · ${resumo(f)}`)),
  el('div', { className: 'lado' }, soIcone('salvar-atual', t('salvarPrompt'), () => editarPrompt({ texto: f.texto, titulo: umaLinha(f.texto), favorito: false, valores: {} }))));

// ---------- Blocos e fotos ----------
const data = (ms) => new Date(ms).toLocaleString(idiomaEmUso(d.idioma), { dateStyle: 'short', timeStyle: 'short' });
/** Como `chamar`, sem apagar o recado que está na tela. */
const ler = (comando, args) => invocar(comando, { conta: d.conta, ...args }).catch(() => { recado(t('erro_interno')); return null; });
const pecas = { dados: () => d, t, chamar, ler, recado, pilula, campo, vazio, data, abrirForm, fecharForm };
const blocos = abaBlocos({ ...pecas, redesenhar: () => { if (aba === 'blocos' && !formulario) desenhar(); } });
const fotos = abaFotos({ ...pecas, redesenhar: () => { if (aba === 'fotos' && !formulario) desenhar(); } });
const partes = { blocos, fotos };

// ---------- Desenho ----------
const itens = {
  blocos: blocos.itens, fotos: fotos.itens,
  prompts: () => {
    const l = visiveis('prompts').filter((p) => (!categoria || p.categoria === categoria) && contem([p.titulo, p.texto, p.categoria].join('\n')));
    return l.length ? l.map(cartaoPrompt) : [vazio(d.prompts.length ? 'vazioBusca' : 'vazioPrompts')];
  },
  perfis: () => { const l = visiveis('perfis'); return l.length ? l.map(cartaoPerfil) : [vazio('vazioPerfis')]; },
  historico: () => [...(feitos.length ? feitos.map(cartaoFeito) : [vazio(busca ? 'vazioBusca' : 'vazioHistorico')]), ...(temMais ? [pilula(t('carregarMais'), () => carregar(true))] : [])],
};
const topo = {
  blocos: blocos.topo, fotos: fotos.topo,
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
  blocos: blocos.pe, fotos: fotos.pe,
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
  $('#abas').replaceChildren(...ABAS.map((a) => el('button', { role: 'tab', ariaSelected: String(a === aba), onclick: () => irPara(a) }, icone(a), el('span', {}, t(a)))));
  if (formulario) { $('#lista').replaceChildren(...formulario()); return; }
  $('#lista').replaceChildren(el('div', { className: 'topo' }, ...topo[aba]()), el('div', { id: 'itens' }), el('div', { id: 'pe', className: 'acoes' }));
  desenharItens();
};
const irPara = (a) => {
  if (a !== aba) partes[aba]?.sair();
  aba = a; formulario = null; usando = null; confirmaLimpar = false; busca = '';
  if (!pendente) recado();
  desenhar();
  if (a === 'historico') carregar();
  partes[a]?.entrar?.();
};

// ---------- O que o app chama ----------
/** Etiqueta criada a partir de uma foto: já entra nela ao salvar. */
const novaEtiqueta = async () => {
  const f = await invocar('foto_pendente').catch(() => null);
  irPara('fotos');
  if (f?.foto && f.conta === d.conta) fotos.nova(f.foto);
};
const daFoto = async () => {
  const f = await invocar('foto_pendente').catch(() => null);
  if (!f || f.conta !== d.conta) return;
  const c = f.config;
  const igual = c && d.perfis.find((x) => x.modelo === c.modelo && x.quantidade === c.quantidade && JSON.stringify(Object.entries(x.opcoes).sort()) === JSON.stringify(Object.entries(c.opcoes).sort()));
  aba = 'prompts';
  editarPrompt({ texto: f.texto, titulo: umaLinha(f.texto), perfil_id: igual?.id ?? null, favorito: false, valores: {} }, igual ? null : c);
};
window.abrirAba = (a) => { if (a === 'novo-perfil') novoPerfil(); else if (a === 'foto') daFoto(); else if (a === 'nova-etiqueta') novaEtiqueta(); else { irPara(a); $('#busca')?.focus(); } };
window.historicoMudou = () => { if (aba === 'historico' && !formulario) carregar(); };
window.fotosMudaram = () => { if (aba === 'fotos' && !formulario) fotos.mudaram(); };
window.atualizar = (novo) => {
  const antes = d;
  d = novo;
  if (antes.conta !== d.conta) { partes[aba]?.sair(); irPara(aba); return; }
  // O texto do site muda a cada tecla: só redesenha se mudou algo que aparece aqui.
  const aparece = (x) => JSON.stringify([x.perfis, x.prompts, x.contas, x.inicio, x.ultima?.perfil_id, x.tema, x.fonte, x.idioma, x.blocos, x.etiquetas, x.copias, aba === 'blocos' && x.ultima?.texto]);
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
