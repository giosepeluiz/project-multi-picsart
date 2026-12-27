// Painel lateral: prompts, blocos, perfis, fotos e histórico da conta aberta.
import { $, aoMudarSistema, aparencia, el, icone, idiomaEmUso, invocar, traduzir } from './comum.js';
import { desfazerCampo, lembrados, lerCampos, limparNome, limparValor, mudarCampo, preencher, sugerido, VALOR_MAXIMO, variaveisEm } from './campos.js';
import { ajudaCampos } from './painel-ajuda.js';
import { abaBlocos } from './painel-blocos.js';
import { ligarBorda } from './painel-borda.js';
import { abaFotos } from './painel-fotos.js';
import { opcaoEmTexto } from './opcoes.js';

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
const pilula = (texto, onclick, classe = '', desenho = '') => el('button', { type: 'button', className: 'pilula ' + classe, onclick }, ...(desenho ? [icone(desenho)] : []), texto);
const soIcone = (desenho, dica, onclick, extra = {}) => el('button', { type: 'button', className: 'icone', title: dica, ariaLabel: dica, onclick, ...extra }, icone(desenho));
const campo = (rotulo, entrada, dica) => el('label', { className: 'campo' }, el('span', {}, rotulo), entrada, ...(dica ? [el('small', {}, dica)] : []));
const resumo = (c) => [...(c.modo === 'video' ? [t('video')] : []), c.modelo_nome || c.modelo, ...Object.entries(c.opcoes).map(([k, v]) => opcaoEmTexto(k, v, t)).filter((v) => v !== null), ...(c.quantidade > 1 ? [`${c.quantidade}×`] : [])].join(' · ');
const nomeConta = (c) => c.apelido || c.nome || t('conta', { n: c.id });
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const contem = (s) => semAcento(s).includes(semAcento(busca.trim()));
const vazio = (chave) => el('p', { className: 'cinza vazio' }, t(chave));
/** Texto com o conteúdo dos campos marcado. */
const comCampos = (texto) => {
  let i = 0;
  const pedacos = lerCampos(texto).partes.flatMap((p) => { const r = [texto.slice(i, p.ini), el('mark', {}, texto.slice(p.ini + 1, p.fim - 1).trim())]; i = p.fim; return r; });
  return [...pedacos, texto.slice(i)];
};
/** Um desenho por campo, com o título do grupo antes do primeiro. */
const porGrupo = (campos, desenho) => { let g = ''; return campos.flatMap((c, i) => { const novo = c.grupo && c.grupo !== g; g = c.grupo; return [...(novo ? [el('h3', { className: 'do-grupo' }, c.grupo)] : []), desenho(c, i)]; }); };

const caixaBusca = () => el('div', { className: 'busca' }, icone('buscar'), el('input', { id: 'busca', type: 'search', placeholder: t('buscar'), ariaLabel: t('buscar'), value: busca, oninput: (e) => { busca = e.target.value; if (aba === 'historico') carregar(); else desenharItens(); } }));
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
  const seta = (jeito, dica, passo) => el('button', { type: 'button', className: `pilula ${jeito}`, title: t(dica), ariaLabel: t(dica), disabled: !podeTrocar(i + passo), onclick: () => mover(passo) }, icone('acima'));
  return el('div', { className: 'acoes' },
    pilula(t('duplicar'), async () => {
      const copia = { ...item, id: null, [tipo === 'perfis' ? 'nome' : 'titulo']: t('copia', { nome }) };
      if (await chamar(tipo === 'perfis' ? 'perfil_salvar' : 'prompt_salvar', tipo === 'perfis' ? { perfil: copia } : { prompt: copia }) !== undefined) fecharForm();
    }, '', 'duplicar'),
    seta('', 'subir', -1), seta('de-ponta', 'descer', 1),
    ...(outras.length ? [copiarPara(tipo, () => [item.id], outras)] : []),
    pilula(t('excluir'), () => excluir(tipo, item, nome), 'perigo', 'excluir'),
  );
};
const copiarPara = (tipo, ids, outras) => el('select', { ariaLabel: t('copiarPara'), onchange: async (e) => {
  const para = Number(e.target.value);
  e.target.value = '';
  if (para && await chamar('item_copiar', { tipo, ids: ids(), para }) !== undefined) recado(t('copiadoPara', { nome: nomeConta(d.contas.find((c) => c.id === para)) }));
} }, el('option', { value: '' }, t('copiarPara')), ...outras.map((c) => el('option', { value: c.id }, nomeConta(c))));

// ---------- Prompts ----------
const aplicarPrompt = async (p, respostas, como) => {
  const valores = Object.entries(respostas).filter(([, v]) => v);
  if (await chamar('prompt_usar', { id: p.id, texto: preencher(p.texto, respostas), valores, como }) !== undefined) { usando = null; desenharItens(); }
};
const usarPrompt = (p) => {
  const { campos } = lerCampos(p.texto);
  const temTexto = !!d.ultima?.texto.trim();
  if (!campos.length && !temTexto) { aplicarPrompt(p, {}, 'substituir'); return; }
  usando = usando?.id === p.id ? null : { id: p.id, campos, temTexto, respostas: Object.fromEntries(campos.map((c) => [c.nome, sugerido(p.valores, c)])) };
  desenharItens();
  $('.uso-aberto input, .uso-aberto button')?.focus();
};
const pedirValores = (p) => {
  let como = 'substituir';
  const { campos, respostas } = usando;
  const entrada = (c, i) => {
    if (c.opcoes.length) {
      const botoes = c.opcoes.map((o) => el('button', { type: 'button', className: 'ficha', ariaPressed: String(o === respostas[c.nome]), onclick: () => {
        respostas[c.nome] = o;
        botoes.forEach((b, j) => { b.ariaPressed = String(c.opcoes[j] === o); });
      } }, o));
      return el('div', { className: 'escolha', role: 'group', ariaLabel: c.rotulo }, el('span', { title: c.rotulo }, ...quebravel(c.rotulo)), el('div', { className: 'fichas' }, ...botoes));
    }
    const antes = [...new Set([...lembrados(p.valores, c), c.inicial].filter(Boolean))];
    return campo(c.rotulo, el('span', { className: 'com-lista' },
      el('input', { value: respostas[c.nome], placeholder: c.inicial || c.rotulo, maxLength: VALOR_MAXIMO, onfocus: (e) => e.target.select(), oninput: (e) => { respostas[c.nome] = e.target.value.trim(); }, list: 'v' + i, autocomplete: 'off' }),
      el('datalist', { id: 'v' + i }, ...antes.map((v) => el('option', { value: v })))));
  };
  const comInicial = campos.filter((c) => c.inicial);
  const enviar = (texto, modo, classe) => el('button', { type: 'submit', className: 'pilula ' + classe, onclick: () => { como = modo; } }, texto);
  return el('form', { className: 'uso-aberto', onsubmit: (e) => {
    e.preventDefault();
    aplicarPrompt(p, respostas, como);
  } },
    ...porGrupo(campos, entrada),
    ...(usando.temTexto ? [el('p', { className: 'cinza' }, t('temTexto'))] : []),
    el('div', { className: 'acoes' },
      ...(usando.temTexto ? [enviar(t('substituir'), 'substituir', 'destaque'), enviar(t('juntar'), 'juntar', '')] : [enviar(t('usar'), 'substituir', 'destaque')]),
      ...(comInicial.length ? [pilula(t('valoresDoTexto'), () => { for (const c of comInicial) respostas[c.nome] = c.inicial; desenharItens(); })] : []),
      pilula(t('cancelar'), () => { usando = null; desenharItens(); })));
};
/** Nome de variável longo quebra depois de um `_`. */
const quebravel = (nome) => nome.split(/(?<=_)/).flatMap((s, i) => (i ? [el('wbr'), s] : [s]));
const umaLinha = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 40);
const mesmaConfig = (x, c) => x.modo === c.modo && x.modelo === c.modelo && x.quantidade === c.quantidade && JSON.stringify(Object.entries(x.opcoes).sort()) === JSON.stringify(Object.entries(c.opcoes).sort());
/** Prompt novo com o modelo e as opções usados. Se um perfil salvo é igual, o prompt se liga a ele em vez de criar outro. */
const promptNovo = (texto, config) => {
  const igual = config && d.perfis.find((x) => mesmaConfig(x, config));
  editarPrompt({ texto, titulo: umaLinha(texto), perfil_id: igual?.id ?? null, favorito: false, valores: {} }, igual ? null : config);
};
/** `config` vira um perfil novo junto com o prompt, se a pessoa quiser guardar as configurações. */
const editarPrompt = (p, config = null) => abrirForm(() => {
  const titulo = el('input', { value: p.titulo || '', maxLength: 80, required: true });
  const texto = el('textarea', { className: 'texto-prompt', value: p.texto || '', maxLength: 20000, required: true });
  // O valor inicial de uma variável mora no texto. O de um campo sem valor no texto, em `valores`.
  const valores = structuredClone(p.valores || {});
  const antes = new Map(lerCampos(texto.value).campos.map((c) => [c.nome, c.valor]));
  const quadro = el('div', { className: 'campos' });
  let campos = [], desenhado = null, linhas = [], escrevendo = false;
  /** Escreve no texto aceitando Ctrl+Z, sem tirar a pessoa do lugar em que está. */
  const escrever = (trocas) => {
    const foco = document.activeElement, marca = [foco?.selectionStart, foco?.selectionEnd], lista = $('#lista'), rolagem = [texto.scrollTop, lista.scrollTop];
    escrevendo = true;
    texto.focus({ preventScroll: true });
    for (const [ini, fim, novo] of [...trocas].sort((x, y) => y[0] - x[0])) { texto.setSelectionRange(ini, fim); document.execCommand('insertText', false, novo); }
    escrevendo = false;
    if (foco !== texto && foco?.isConnected) { foco.focus({ preventScroll: true }); if (marca[0] != null) foco.setSelectionRange(...marca); }
    [texto.scrollTop, lista.scrollTop] = rolagem;
    desenharCampos();
  };
  const primeiroValor = (c) => c.valor || lembrados(valores, c)[0] || '';
  const criarCampo = () => {
    recado();
    const [ini, fim] = [texto.selectionStart, texto.selectionEnd], parte = texto.value.slice(ini, fim);
    const variaveis = variaveisEm(parte);
    if (variaveis) { escrever([[ini, fim, variaveis]]); return; }
    const cheio = parte.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();
    if (cheio.length > VALOR_MAXIMO) { recado(t('campoLongo', { n: VALOR_MAXIMO })); return; }
    // Sem nada selecionado entra um campo novo, com o nome pronto para trocar. Os espaços das pontas ficam fora do campo.
    const nome = cheio.slice(0, 60).trim() || t('campoNovo');
    if (cheio) valores[nome] = [cheio, ...(valores[nome] || []).filter((v) => v !== cheio)].slice(0, 10);
    escrever([[ini, fim, parte.match(/^\s*/)[0] + `[${nome}]` + (cheio ? parte.match(/\s*$/)[0] : '')]]);
    linhas[campos.findIndex((c) => c.partes.some((x) => x.ini >= ini && x.ini <= fim))]?.nome.select();
  };
  // A troca no texto espera o foco chegar onde a pessoa clicou.
  const mudar = (i, o) => setTimeout(() => {
    const c = campos[i], velhos = lembrados(valores, c);
    if (o.nome) { delete valores[c.nome]; }
    escrever(mudarCampo(texto.value, c, o));
    if (o.nome && campos[i] && velhos.length) valores[campos[i].nome] ??= velhos;
    desenharCampos(true);
  });
  const linhaDeCampo = (c, i) => {
    const semEnviar = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
    const nome = el('input', { className: 'nome', value: c.rotulo, title: c.rotulo, maxLength: 60, ariaLabel: t('campoNome'), onkeydown: semEnviar, onchange: (e) => {
      const novo = limparNome(e.target.value);
      if (!novo || novo === campos[i].rotulo) e.target.value = campos[i].rotulo; else mudar(i, { nome: novo });
    } });
    const valor = el('input', { value: primeiroValor(c), placeholder: t('campoVazio'), maxLength: VALOR_MAXIMO, ariaLabel: `${t('campoInicial')}: ${c.rotulo}`, onkeydown: semEnviar, onchange: (e) => {
      const v = limparValor(e.target.value), x = campos[i];
      if (x.partes.every((q) => q.forma === 'nome')) valores[x.nome] = v ? [v, ...lembrados(p.valores, x).filter((y) => y !== v)].slice(0, 10) : [];
      else if (v !== x.valor) mudar(i, { valor: v });
    } });
    const raiz = el('div', { className: 'do-campo' }, nome, valor, soIcone('fechar', t('campoDesfazer'), () => escrever(desfazerCampo(campos[i], primeiroValor(campos[i])))));
    linhas[i] = { nome, valor };
    return raiz;
  };
  const desenharCampos = (forcar) => {
    if (escrevendo) return;
    campos = lerCampos(texto.value).campos;
    const forma = JSON.stringify(campos.map((c) => [c.nome, c.valor, c.grupo]));
    if (!forcar && forma === desenhado) return;
    // Mesmos lugares: só os textos mudam, e quem está digitando ou clicando não perde o lugar.
    const mesmos = desenhado && JSON.parse(desenhado).map((c) => c[2]).join('\n') === campos.map((c) => c.grupo).join('\n') && linhas.length === campos.length;
    desenhado = forma;
    if (mesmos) {
      campos.forEach((c, i) => { for (const [e, v] of [[linhas[i].nome, c.rotulo], [linhas[i].valor, primeiroValor(c)]]) if (e.value !== v && (forcar || e !== document.activeElement)) e.value = v; linhas[i].nome.title = c.rotulo; });
      return;
    }
    linhas = [];
    quadro.hidden = !campos.length;
    quadro.replaceChildren(...(campos.length ? [el('div', { className: 'do-campo titulos', ariaHidden: 'true' }, el('span', {}, t('campoNome')), el('span', {}, t('campoInicial')))] : []), ...porGrupo(campos, linhaDeCampo));
  };
  texto.addEventListener('input', () => desenharCampos());
  const ajuda = ajudaCampos(t);
  const info = soIcone('info', t('ajuda'), () => { ajuda.hidden = !ajuda.hidden; info.ariaExpanded = String(!ajuda.hidden); }, { ariaExpanded: 'false', 'aria-controls': 'ajuda-campos' });
  const criar = el('div', { className: 'criar-campo' },
    el('button', { type: 'button', className: 'pilula', onmousedown: (e) => e.preventDefault(), onclick: criarCampo }, icone('campo'), t('campoCriar')), info);
  desenharCampos();
  const perfil = el('select', { ariaLabel: t('perfilLigado') }, ...(config ? [el('option', { value: 'novo', selected: true }, t('perfilNovo', { nome: resumo(config) }))] : []), ...d.perfis.map((x) => el('option', { value: x.id, selected: x.id === p.perfil_id }, x.nome)));
  const dicaGuardar = el('small', {});
  const guardar = el('button', { type: 'button', id: 'guardar-config', className: 'interruptor', role: 'switch', 'aria-labelledby': 'nome-guardar', onclick: () => mudarGuardar(guardar.ariaChecked !== 'true') });
  const mudarGuardar = (sim) => { guardar.ariaChecked = String(sim); perfil.hidden = !sim; dicaGuardar.textContent = t(sim ? 'guardarConfigSim' : 'guardarConfigNao'); };
  mudarGuardar(!!config || d.perfis.some((x) => x.id === p.perfil_id));
  const cat = el('input', { value: p.categoria || '', maxLength: 40, list: 'lista-categorias' });
  const lista = el('datalist', { id: 'lista-categorias' }, ...categorias().map((c) => el('option', { value: c })));
  return [el('form', { onsubmit: async (e) => {
    e.preventDefault();
    const comConfig = guardar.ariaChecked === 'true';
    if (comConfig && perfil.value === 'novo') {
      const { modo, modelo, modelo_nome, opcoes, quantidade } = config;
      const id = await chamar('perfil_salvar', { perfil: { id: null, nome: resumo(config).slice(0, 60), modo, modelo, modelo_nome, opcoes, quantidade } });
      if (id === undefined) return;
      p = { ...p, perfil_id: id }; config = null; // se o prompt falhar, não cria o perfil de novo
      perfil.options[0].value = id;
    }
    // Quem mudou o valor no texto quer ver esse valor ao usar, e não o último usado.
    const lembrar = lerCampos(texto.value).campos.map((c) => {
      const l = lembrados(valores, c);
      return [c.nome, c.inicial && antes.get(c.nome) !== c.valor ? [c.inicial, ...l.filter((v) => v !== c.inicial)].slice(0, 10) : l];
    });
    const prompt = { ...p, valores: Object.fromEntries(lembrar.filter(([, v]) => v.length)), titulo: titulo.value, texto: texto.value, perfil_id: (comConfig && Number(perfil.value)) || null, categoria: cat.value || null };
    if (await chamar('prompt_salvar', { prompt }) !== undefined) { aba = 'prompts'; fecharForm(); }
  } },
    campo(t('nome'), titulo), campo(t('texto'), texto), criar, ajuda, quadro, 
    ...(perfil.options.length ? [el('div', { className: 'campo guardar' }, el('div', { className: 'linha' }, el('b', { id: 'nome-guardar' }, t('guardarConfig')), guardar), dicaGuardar, perfil)] : []),
    campo(t('categoria'), el('span', { className: 'com-lista' }, cat, lista)),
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
const atual = () => (['image', 'video'].includes(d.ultima?.modo) ? d.ultima : null);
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
  el('div', { className: 'lado' }, soIcone('salvar-atual', t('salvarPrompt'), () => promptNovo(f.texto, f))));

// ---------- Blocos e fotos ----------
const data = (ms) => new Date(ms).toLocaleString(idiomaEmUso(d.idioma), { dateStyle: 'short', timeStyle: 'short' });
/** Como `chamar`, sem apagar o recado que está na tela. */
const ler = (comando, args) => invocar(comando, { conta: d.conta, ...args }).catch(() => { recado(t('erro_interno')); return null; });
const pecas = { dados: () => d, t, chamar, ler, recado, pilula, campo, vazio, caixaBusca, contem, soIcone, data, abrirForm, fecharForm };
const blocos = abaBlocos({ ...pecas, redesenhar: () => { if (aba === 'blocos' && !formulario) desenhar(); }, redesenharItens: () => desenharItens() });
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
    return [pilula(t('novoPrompt'), () => promptNovo(d.ultima?.texto || '', atual()), '', 'adicionar-conta'),
      caixaBusca(), ...(categorias().length ? [el('div', { className: 'fichas' }, ficha('', t('todas')), ...categorias().map((c) => ficha(c, c)))] : [])];
  },
  perfis: () => [pilula(t('salvarAtual'), novoPerfil, '', 'salvar-atual'),
    campo(t('aoAbrir'), el('select', { id: 'inicio', onchange: (e) => chamar('inicio_definir', { perfil: Number(e.target.value) || null }) },
      el('option', { value: '' }, t('ultimaUsada')), ...d.perfis.map((p) => el('option', { value: p.id, selected: p.id === d.inicio }, t('semprePerfil', { nome: p.nome })))))],
  historico: () => [caixaBusca()],
};
const pe = {
  blocos: blocos.pe, fotos: fotos.pe,
  prompts: () => (d.contas.length > 1 && d.prompts.length ? [copiarTodos('prompts')] : []),
  perfis: () => [...(d.contas.length > 1 && d.perfis.length ? [copiarTodos('perfis')] : []), pilula(t('reporFabrica'), () => chamar('repor_fabrica'), '', 'recomecar')],
  historico: () => (!feitos.length ? [] : confirmaLimpar
    ? [el('p', { className: 'cinza' }, t('confirmaLimpar')), pilula(t('limpar'), async () => { confirmaLimpar = false; await chamar('historico_limpar'); carregar(); }, 'perigo'), pilula(t('cancelar'), () => { confirmaLimpar = false; desenharItens(); })]
    : [pilula(t('limparHistorico'), () => { confirmaLimpar = true; desenharItens(); }, '', 'excluir')]),
};
const copiarTodos = (tipo) => { const s = copiarPara(tipo, () => d[tipo].map((x) => x.id), d.contas.filter((c) => c.id !== d.conta)); s.options[0].textContent = s.ariaLabel = t('copiarTodos'); return s; };

const desenharItens = () => {
  $('#itens')?.replaceChildren(...itens[aba]());
  $('#pe')?.replaceChildren(...pe[aba]());
  $('#base')?.replaceChildren(...(partes[aba]?.base?.() || []));
};
const desenhar = () => {
  aparencia(d);
  $('#fechar').title = $('#fechar').ariaLabel = t('fechar');
  $('#borda').title = $('#borda').ariaLabel = t('borda');
  $('#abas').replaceChildren(...ABAS.map((a) => el('button', { role: 'tab', ariaSelected: String(a === aba), onclick: () => irPara(a) }, icone(a), el('span', {}, t(a)))));
  if (formulario) { $('#lista').replaceChildren(...formulario()); return; }
  $('#lista').replaceChildren(el('div', { className: 'topo' }, ...topo[aba]()), el('div', { id: 'itens' }), el('div', { id: 'pe', className: 'acoes' }), el('div', { id: 'base' }));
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
  aba = 'prompts';
  promptNovo(f.texto, f.config);
};
window.abrirAba = (a) => { if (a === 'novo-perfil') novoPerfil(); else if (a === 'foto') daFoto(); else if (a === 'nova-etiqueta') novaEtiqueta(); else { irPara(a); $('#busca')?.focus(); } };
window.historicoMudou = () => { if (aba === 'historico' && !formulario) carregar(); };
window.fotosMudaram = () => { if (aba === 'fotos' && !formulario) fotos.mudaram(); };
window.atualizar = (novo) => {
  const antes = d;
  d = novo;
  if (antes.conta !== d.conta) { partes[aba]?.sair(); irPara(aba); return; }
  // O texto do site muda a cada tecla: só redesenha se mudou algo que aparece aqui.
  const aparece = (x) => JSON.stringify([x.perfis, x.prompts, x.contas, x.inicio, x.ultima?.perfil_id, x.tema, x.fonte, x.idioma, x.blocos, x.blocosImagens, x.etiquetas, x.copias, aba === 'blocos' && [x.ultima?.modo, x.ultima?.texto]]);
  if (formulario || aparece(antes) === aparece(d)) return;
  const foco = document.activeElement?.id;
  desenhar();
  if (foco) document.getElementById(foco)?.focus();
};

const fechar = async () => { await confirmarPendente(); usando = null; formulario = null; await chamar('lateral', { aba: null }); };
$('#fechar').onclick = fechar;
ligarBorda();
document.querySelectorAll('[data-icone]').forEach((i) => i.style.setProperty('--i', `url(icones/${i.dataset.icone}.svg)`));
aoMudarSistema(() => aparencia(d));
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  if ($('dialog[open]')) return; // a janela da foto cuida do Esc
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
