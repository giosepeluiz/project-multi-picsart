// Barra do topo e painel de Configurações. Todo texto de fora entra por textContent, nunca como HTML.
const invocar = window.__TAURI_INTERNALS__.invoke;
const CORES = ['#FF47FF', '#42C6FF', '#24C7C2', '#FFB340', '#A78BFA'];
const IDIOMAS = { 'pt-BR': 'Português (Brasil)', 'pt-PT': 'Português (Portugal)', en: 'English', es: 'Español' };
const textos = await (await fetch('textos.json')).json();
const $ = (s) => document.querySelector(s);

let estado = await invocar('estado');
let categoria = 'aparencia';
let confirmar = null; // conta à espera da confirmação de remoção

// ---------- Textos ----------
const idiomaEmUso = () => {
  if (estado.idioma !== 'sistema') return estado.idioma;
  const s = navigator.language;
  return textos[s] ? s : s.startsWith('pt') ? 'pt-PT' : s.startsWith('es') ? 'es' : 'en';
};
const t = (chave, v = {}) => (textos[idiomaEmUso()].app[chave] ?? textos['pt-BR'].app[chave] ?? '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

/** Cria um elemento: atributos, eventos (`on...`) e filhos. */
const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'role') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...filhos);
  return e;
};
const icone = (nome) => { const i = el('i'); i.style.setProperty('--i', `url(icones/${nome}.svg)`); return i; };
document.querySelectorAll('[data-icone]').forEach((i) => i.style.setProperty('--i', `url(icones/${i.dataset.icone}.svg)`));

const recado = (texto = '') => { $('#recado').textContent = texto; };
const chamar = async (comando, args) => {
  recado();
  try { return await invocar(comando, args); } catch (e) { recado(t('erro_' + e) || t('erro_interno')); return undefined; }
};

// ---------- Barra ----------
const nomeDe = (c) => c.apelido || c.nome || t('conta', { n: c.id });
const foto = (c) => {
  const inicial = nomeDe(c).replace('@', '').charAt(0).toUpperCase();
  const f = el('span', { className: 'foto', ariaHidden: 'true' }, c.nome || c.apelido ? inicial : String(c.id));
  if (c.foto) { const img = el('img', { src: c.foto, alt: '', referrerPolicy: 'no-referrer' }); img.onload = () => f.replaceChildren(img); }
  return f;
};
const desenharBarra = () => {
  $('#contas').replaceChildren(...estado.contas.map((c) => {
    const ativa = c.id === estado.ativa;
    const b = el('button', { className: 'conta', role: 'tab', ariaSelected: String(ativa), title: `${nomeDe(c)} (Ctrl+${c.id})`, ariaLabel: nomeDe(c), onclick: () => irPara(c.id) }, foto(c));
    if (ativa) b.append(el('b', {}, nomeDe(c)));
    b.style.setProperty('--da-conta', CORES[c.id - 1]);
    return b;
  }));
  $('#adicionar').hidden = estado.contas.length >= estado.max;
  $('#barra').style.setProperty('--cor', CORES[estado.ativa - 1]);
};
const irPara = async (id) => { if (!$('#fundo').hidden) await fecharPainel(); chamar('trocar', { id }); };

const escuroDoSistema = matchMedia('(prefers-color-scheme: dark)');
const aplicarAparencia = () => {
  const r = document.documentElement;
  r.dataset.modo = estado.tema === 'sistema' ? (escuroDoSistema.matches ? 'escuro' : 'claro') : estado.tema;
  r.dataset.fonte = estado.fonte;
  r.lang = idiomaEmUso();
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = e.ariaLabel = t(e.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.ariaLabel = t(e.dataset.i18nAria); });
};
escuroDoSistema.addEventListener('change', aplicarAparencia);

/** Chamada pelo app quando algo muda. */
window.atualizar = (novo) => {
  estado = novo;
  aplicarAparencia();
  desenharBarra();
  if (!$('#fundo').hidden) desenharPainel();
};

// ---------- Painel ----------
const escolha = (chave, opcoes) => el('div', { className: 'linha' },
  el('div', {}, el('label', { htmlFor: chave }, t(chave)), el('p', {}, t(chave + 'Dica'))),
  el('select', { id: chave, onchange: (e) => chamar('definir', { chave, valor: e.target.value }) },
    ...opcoes.map(([v, nome]) => el('option', { value: v, selected: estado[chave] === v }, nome))));

const TELAS = {
  aparencia: () => [
    escolha('tema', [['sistema', t('sistema')], ['claro', t('claro')], ['escuro', t('escuro')]]),
    escolha('fonte', [['pequeno', t('pequeno')], ['medio', t('medio')], ['grande', t('grande')], ['muito-grande', t('muitoGrande')]]),
    escolha('idioma', [['sistema', t('sistema')], ...Object.entries(IDIOMAS)]),
  ],
  contas: () => [
    el('p', { className: 'cinza' }, t('contasDica')),
    ...estado.contas.map((c) => {
      const f = foto(c);
      f.style.setProperty('--da-conta', CORES[c.id - 1]);
      if (confirmar === c.id) {
        return el('div', { className: 'linha', role: 'alertdialog' }, el('p', {}, t('confirmaRemover', { nome: nomeDe(c) })),
          el('button', { className: 'pilula', onclick: () => { confirmar = null; desenharPainel(); } }, t('cancelar')),
          el('button', { className: 'pilula perigo', onclick: async (e) => { e.target.disabled = true; confirmar = null; await chamar('remover', { id: c.id }); desenharPainel(); } }, t('remover')));
      }
      return el('div', { className: 'linha' }, f,
        el('input', { value: c.apelido || '', placeholder: c.nome || t('conta', { n: c.id }), maxLength: 40, ariaLabel: t('apelido'), onchange: (e) => chamar('renomear', { id: c.id, apelido: e.target.value }) }),
        el('button', { className: 'pilula', onclick: () => { confirmar = c.id; desenharPainel(); } }, t('remover')));
    }),
  ],
  privacidade: () => t('politica').split('\n').map((p) => el('p', {}, p)),
  sobre: () => {
    const corpo = el('div');
    invocar('tecnicas').then((i) => {
      const versao = `${i.versao} (beta)`;
      const linhas = [
        [t('aplicativo'), `Multi PicsArt ${versao}`], [t('tipo'), i.portatil ? t('portatil') : t('local')], ['Framework', `Tauri ${i.tauri}`],
        ['WebView2', i.webview], [t('idioma'), IDIOMAS[idiomaEmUso()]], [t('tema'), t(estado.tema)],
        [t('fonte'), getComputedStyle(document.body).fontSize], [t('tela'), `${screen.width} × ${screen.height} @${devicePixelRatio}x`],
      ];
      const contato = (qual, desenho, rotulo, valor) => el('button', { onclick: () => chamar('abrir_link', { qual }) }, icone(desenho), el('span', {}, el('span', {}, rotulo), el('b', {}, valor)));
      corpo.replaceChildren(
        el('div', { className: 'app' }, el('img', { src: 'icones/app.svg', width: 56, height: 56, alt: '' }),
          el('div', {}, el('strong', {}, 'Multi PicsArt'), el('span', { className: 'beta' }, 'BETA'), el('p', { className: 'cinza' }, t('versao', { v: versao })))),
        el('p', {}, t('descricao')), el('p', { className: 'cinza' }, t('independente')),
        el('h2', {}, t('autoria')), el('p', {}, t('autor')),
        el('div', { className: 'contatos' },
          contato('instagram', 'instagram', 'Instagram', '@giosepeluiz'), contato('github', 'github', 'GitHub', 'giosepeluiz'),
          contato('facebook', 'facebook', 'Facebook', 'giosepeluiz'), contato('email', 'mail', t('email'), 'contato@arqueirover.de')),
        el('h2', {}, t('licenca')), el('p', {}, t('licencaTexto')),
        el('h2', {}, t('tecnicas')), el('dl', {}, ...linhas.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))),
        el('button', { className: 'pilula', onclick: async (e) => { await navigator.clipboard.writeText(linhas.map((l) => l.join(': ')).join('\n')); e.target.textContent = t('copiado'); } }, t('copiarTecnicas')));
    });
    return [corpo];
  },
};
const desenharPainel = () => {
  $('#categorias').replaceChildren(...Object.keys(TELAS).map((c) => el('button', { role: 'tab', ariaSelected: String(c === categoria), onclick: () => { categoria = c; confirmar = null; recado(); desenharPainel(); $('#corpo').scrollTop = 0; } }, t(c))));
  const foco = document.activeElement?.id;
  $('#corpo').replaceChildren(...TELAS[categoria]());
  if (foco) document.getElementById(foco)?.focus();
};
const abrirPainel = async () => {
  $('#fundo').hidden = false;
  desenharPainel();
  await invocar('modal', { aberto: true });
  $('#fechar-x').focus();
};
const fecharPainel = async () => {
  document.activeElement?.blur(); // grava um apelido ainda em edição
  confirmar = null;
  await invocar('modal', { aberto: false });
  $('#fundo').hidden = true;
  recado();
  $('#abrir-config').focus();
};

$('#abrir-config').onclick = () => ($('#fundo').hidden ? abrirPainel() : fecharPainel());
$('#fechar-x').onclick = $('#fechar-config').onclick = fecharPainel;
$('#adicionar').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true; // clique duplo não cria duas contas
  if (!$('#fundo').hidden) await fecharPainel();
  await chamar('adicionar');
  b.disabled = false;
};
$('#copiar').onclick = async () => { if (!$('#fundo').hidden) await fecharPainel(); chamar('copiar_atual'); };
document.querySelectorAll('[data-navegar]').forEach((b) => { b.onclick = () => chamar('navegar', { acao: b.dataset.navegar }); });
document.querySelectorAll('[data-janela]').forEach((b) => { b.onclick = () => chamar('janela', { acao: b.dataset.janela }); });
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, #corpo')) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  const aberto = !$('#fundo').hidden;
  if (e.key === 'Escape' && aberto) fecharPainel();
  if (e.ctrlKey && !e.shiftKey && !e.altKey && /^Digit[1-5]$/.test(e.code)) {
    const id = Number(e.code.at(-1));
    e.preventDefault();
    if (estado.contas.some((c) => c.id === id)) irPara(id);
  }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyC') { e.preventDefault(); $('#copiar').click(); }
  // Mantém o Tab dentro do painel aberto.
  if (e.key === 'Tab' && aberto) {
    const f = [...$('#painel').querySelectorAll('button, select, input, [tabindex="0"]')];
    const alvo = e.shiftKey ? f[0] : f.at(-1);
    if (document.activeElement === alvo) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus(); }
  }
});

window.atualizar(estado);
