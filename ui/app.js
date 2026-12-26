// Barra do topo e painel de Configurações.
import { abrirAffinity, desenharAffinity, prepararAffinity } from './affinity.js';
import { abrirVisor, esquecerVisor, prepararVisor, redesenharVisor } from './visor.js';
import { $, aoMudarSistema, aparencia, CORES, el, icone, idiomaEmUso as resolver, invocar, magia, traduzir } from './comum.js';

const IDIOMAS = { 'pt-BR': 'Português (Brasil)', 'pt-PT': 'Português (Portugal)', en: 'English', es: 'Español' };

let estado = await invocar('estado');
let categoria = 'aparencia';
let confirmar = null; // conta à espera da confirmação de remoção
let ocupadaConta = null; // conta com algo em andamento, à espera de confirmar a liberação
let levarPara = '';   // para onde vão os perfis e prompts da conta removida

// ---------- Textos ----------
const idiomaEmUso = () => resolver(estado.idioma);
const t = (chave, v) => traduzir(idiomaEmUso(), 'app', chave, v);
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
/** "Créditos: 1.240 · Renova em 12/01/2027" */
const saldoDe = (c) => {
  if (typeof c.creditos !== 'number') return '';
  const quando = c.renova ? new Date(c.renova) : NaN;
  return [t('creditos', { n: numero(c.creditos) }), ...(quando > Date.now() ? [t('renova', { data: quando.toLocaleDateString(idiomaEmUso()) })] : [])].join(' · ');
};
const numero = (n) => n.toLocaleString(idiomaEmUso());
const desenharBarra = () => {
  $('#contas').replaceChildren(...estado.contas.map((c) => {
    const ativa = c.id === estado.ativa;
    // Só quem está fora da tela precisa de sinal.
    const g = !ativa && estado.geracoes[c.id];
    const sinal = g?.pronta ? 'pronta' : g?.andando ? 'andando' : '';
    const nome = sinal ? `${nomeDe(c)}: ${t('geracao_' + sinal)}` : nomeDe(c);
    const b = el('button', { className: 'conta ' + sinal, role: 'tab', ariaSelected: String(ativa), title: [`${nome} (Ctrl+${c.id})`, saldoDe(c)].filter(Boolean).join('\n'), ariaLabel: [nome, saldoDe(c)].filter(Boolean).join('. '), onclick: () => irPara(c.id) }, foto(c));
    if (ativa) b.append(el('b', {}, nomeDe(c)), ...(typeof c.creditos === 'number' ? [el('small', { className: 'saldo' }, icone('creditos'), numero(c.creditos))] : []));
    b.style.setProperty('--da-conta', CORES[c.id - 1]);
    return b;
  }));
  $('#foco').ariaPressed = String(estado.foco);
  $('#foco').title = $('#foco').ariaLabel = t(estado.foco ? 'focoSair' : 'foco');
  $('#adicionar').hidden = estado.contas.length >= estado.max;
  $('#barra').style.setProperty('--cor', CORES[estado.ativa - 1]);
};
const irPara = async (id) => { if (!$('#fundo').hidden) await fecharPainel(); chamar('trocar', { id }); };

const aplicarAparencia = () => {
  aparencia(estado);
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = e.ariaLabel = t(e.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.ariaLabel = t(e.dataset.i18nAria); });
};
aoMudarSistema(aplicarAparencia);

/** Chamada pelo app quando algo muda. */
window.atualizar = (novo) => {
  estado = novo;
  aplicarAparencia();
  desenharBarra();
  if (!$('#fundo').hidden && !$('#painel').hidden) desenharPainel();
  if (!$('#affinity').hidden) desenharAffinity();
  if (!$('#visor').hidden) redesenharVisor();
  $('#abrindo p').textContent = traduzir(idiomaEmUso(), 'pagina', 'carregando').split('|')[0];
};

// ---------- Painel ----------
const escolha = (chave, opcoes) => el('div', { className: 'linha' },
  el('div', {}, el('label', { htmlFor: chave }, t(chave)), el('p', {}, t(chave + 'Dica'))),
  el('select', { id: chave, onchange: (e) => chamar('definir', { chave, valor: e.target.value }) },
    ...opcoes.map(([v, nome]) => el('option', { value: v, selected: estado[chave] === v }, nome))));

const exportar = async (conta) => { if (await chamar('exportar', { conta })) recado(t('exportado')); };
const importar = async (conta) => {
  const n = await chamar('importar', { conta });
  if (typeof n === 'number') recado(t(n ? 'importado' : 'importadoNada', { n }));
};
const liberar = async (id, forcar) => {
  const livre = await chamar('liberar', { id, forcar });
  ocupadaConta = livre === false ? id : null;
  if (livre) recado(t('liberada'));
  desenharPainel();
};
const contaOuTodas = (id, todas) => el('select', { id, ariaLabel: t('contas') }, el('option', { value: '' }, todas), ...estado.contas.map((c) => el('option', { value: c.id }, nomeDe(c))));

const TELAS = {
  aparencia: () => [
    escolha('tema', [['sistema', t('sistema')], ['claro', t('claro')], ['escuro', t('escuro')]]),
    escolha('fonte', [['pequeno', t('pequeno')], ['medio', t('medio')], ['grande', t('grande')], ['muito-grande', t('muitoGrande')]]),
    escolha('idioma', [['sistema', t('sistema')], ...Object.entries(IDIOMAS)]),
  ],
  downloads: () => [
    escolha('formato', [['original', t('original')], ['ultimo', t('ultimo')], ['png', 'PNG'], ...['baixa', 'media', 'alta'].map((k) => ['jpeg-' + k, `JPEG, ${t('q_' + k)}`]), ['webp', 'WebP'], ['pdf', 'PDF'], ['jxl', 'JPEG XL']]),
    el('p', { className: 'cinza', style: 'margin-top:16px' }, t('formatosDica')),
  ],
  contas: () => [
    el('p', { className: 'cinza' }, t('contasDica')),
    ...estado.contas.map((c) => {
      const f = foto(c);
      f.style.setProperty('--da-conta', CORES[c.id - 1]);
      if (confirmar === c.id) {
        const outras = estado.contas.filter((o) => o.id !== c.id);
        return el('div', { className: 'linha confirma', role: 'alertdialog' }, el('p', {}, t('confirmaRemover', { nome: nomeDe(c) })),
          el('select', { ariaLabel: t('levar'), onchange: (e) => { levarPara = e.target.value; } }, el('option', { value: '' }, t('levarNada')), ...outras.map((o) => el('option', { value: o.id, selected: String(o.id) === levarPara }, t('levarPara', { nome: nomeDe(o) })))),
          el('button', { className: 'pilula', onclick: () => exportar(c.id) }, t('exportarAntes')),
          el('button', { className: 'pilula', onclick: () => { confirmar = null; desenharPainel(); } }, t('cancelar')),
          el('button', { className: 'pilula perigo', onclick: async (e) => { e.target.disabled = true; confirmar = null; await chamar('remover', { id: c.id, copiarPara: Number(levarPara) || null }); desenharPainel(); } }, t('remover')));
      }
      if (ocupadaConta === c.id) {
        return el('div', { className: 'linha confirma', role: 'alertdialog' }, el('p', {}, t('confirmaLiberar', { nome: nomeDe(c) })),
          el('button', { className: 'pilula', onclick: () => { ocupadaConta = null; desenharPainel(); } }, t('cancelar')),
          el('button', { className: 'pilula perigo', onclick: () => liberar(c.id, true) }, t('liberarMesmo')));
      }
      const aberta = estado.abertas.includes(c.id);
      return el('div', { className: 'linha' }, f,
        el('input', { value: c.apelido || '', placeholder: c.nome || t('conta', { n: c.id }), maxLength: 40, ariaLabel: t('apelido'), onchange: (e) => chamar('renomear', { id: c.id, apelido: e.target.value }) }),
        el('small', { className: 'cinza', title: c.creditos_em && saldoDe(c) ? t('saldoVisto', { data: new Date(c.creditos_em).toLocaleString(idiomaEmUso(), { dateStyle: 'short', timeStyle: 'short' }) }) : '' }, [saldoDe(c), t(c.id === estado.ativa ? 'emUso' : aberta ? 'aberta' : 'fechada')].filter(Boolean).join(' · ')),
        aberta && c.id !== estado.ativa ? el('button', { className: 'pilula', title: t('liberarDica'), onclick: () => liberar(c.id, false) }, t('liberar')) : '',
        el('button', { className: 'pilula', onclick: () => { confirmar = c.id; levarPara = ''; desenharPainel(); } }, t('remover')));
    }),
    escolha('memoria', [['15', t('minutos', { n: 15 })], ['30', t('minutos', { n: 30 })], ['60', t('minutos', { n: 60 })], ['nunca', t('nunca')]]),
  ],
  dados: () => [
    el('p', { className: 'cinza' }, t('dadosDica')),
    ...[['exportar', 'todasContas', exportar], ['importar', 'mesmoLugar', importar]].map(([nome, todas, acao]) => el('div', { className: 'linha' },
      el('div', {}, el('b', {}, t(nome)), el('p', {}, t(nome + 'Dica'))), contaOuTodas('conta-' + nome, t(todas)),
      el('button', { className: 'pilula', onclick: () => acao(Number($('#conta-' + nome).value) || null) }, t(nome)))),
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
        el('p', {}, t('descricao')),
        el('h2', {}, t('importante')),
        el('div', { className: 'avisos' }, ...[['pc', 'Dados'], ['creditos', 'Creditos'], ['regras', 'Regras']].map(([desenho, k]) => el('div', {}, icone(desenho), el('div', {}, el('b', {}, t('sobre' + k)), el('p', {}, t(`sobre${k}Texto`)))))),
        el('p', { className: 'cinza' }, t('independente')),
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
  $('#categorias').replaceChildren(...Object.keys(TELAS).map((c) => el('button', { role: 'tab', ariaSelected: String(c === categoria), onclick: () => { categoria = c; confirmar = ocupadaConta = null; recado(); desenharPainel(); $('#corpo').scrollTop = 0; } }, t(c))));
  const foco = document.activeElement?.id;
  $('#corpo').replaceChildren(...TELAS[categoria]());
  if (foco) document.getElementById(foco)?.focus();
};
const abrirPainel = async () => {
  $('#painel').hidden = false;
  $('#fundo').hidden = false;
  desenharPainel();
  await invocar('modal', { aberto: true });
  $('#fechar-x').focus();
};
const fecharPainel = async () => {
  document.activeElement?.blur(); // grava um apelido ainda em edição
  confirmar = ocupadaConta = null;
  await invocar('modal', { aberto: false });
  $('#fundo').hidden = true;
  recado();
  const local = ['#affinity', '#visor'].map($).find((j) => !j.hidden);
  if (local) local.hidden = true; else $('#abrir-config').focus();
  esquecerVisor();
};

// Aparece quando a barra ocupa a janela sem painel: a conta ainda está abrindo.
$('#abrindo').append(magia('abrindo-conta'));
$('#abrindo p').textContent = traduzir(idiomaEmUso(), 'pagina', 'carregando').split('|')[0];

prepararAffinity(t, fecharPainel);
const mostrarSo = (janela) => { for (const j of document.querySelectorAll('.janela')) j.hidden = j !== $(janela); $('#fundo').hidden = false; };
/** Chamada pelo app quando a pessoa clica em Aplicar no Affinity. */
window.abrirAffinity = () => { mostrarSo('#affinity'); abrirAffinity(); };
prepararVisor(t, fecharPainel);
/** Chamada pelo app com uma ou duas fotos já na memória dele. */
window.abrirVisor = () => { mostrarSo('#visor'); abrirVisor(); };

// Seleção do Affinity como referência: o botão só aparece com algo selecionado lá.
let olhando = false;
const olharAffinity = async (agora) => {
  if (olhando || $('#do-affinity').ariaBusy === 'true') return;
  olhando = true;
  const tem = await invocar('affinity_selecionado', { agora }).catch(() => null);
  olhando = false;
  if (tem !== null) $('#do-affinity').hidden = !tem;
};
setInterval(() => olharAffinity(false), 3000);
$('#barra').addEventListener('pointerenter', () => olharAffinity(true));
$('#do-affinity').onclick = async (e) => {
  const b = e.currentTarget;
  if (b.ariaBusy === 'true') return;
  b.ariaBusy = 'true';
  if (!$('#fundo').hidden) await fecharPainel();
  await chamar('affinity_enviar');
  b.ariaBusy = 'false';
};

const alternarFoco = () => chamar('foco', { ligado: !estado.foco });
$('#foco').onclick = alternarFoco;
$('#abrir-config').onclick = () => ($('#fundo').hidden ? abrirPainel() : fecharPainel());
$('#fechar-x').onclick = $('#fechar-config').onclick = fecharPainel;
$('#adicionar').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true; // clique duplo não cria duas contas
  if (!$('#fundo').hidden) await fecharPainel();
  await chamar('adicionar');
  b.disabled = false;
};
document.querySelectorAll('[data-navegar]').forEach((b) => { b.onclick = () => chamar('navegar', { acao: b.dataset.navegar }); });
document.querySelectorAll('[data-janela]').forEach((b) => { b.onclick = () => chamar('janela', { acao: b.dataset.janela }); });
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, #corpo')) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  const aberto = !$('#fundo').hidden;
  if (e.key === 'Escape' && aberto) fecharPainel();
  if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === 'KeyF') { e.preventDefault(); alternarFoco(); }
  if (e.ctrlKey && !e.shiftKey && !e.altKey && /^Digit[1-5]$/.test(e.code)) {
    const id = Number(e.code.at(-1));
    e.preventDefault();
    if (estado.contas.some((c) => c.id === id)) irPara(id);
  }
  // Mantém o Tab dentro do painel aberto.
  if (e.key === 'Tab' && aberto) {
    const f = [...$('.janela:not([hidden])').querySelectorAll('button:enabled, select, input, [tabindex="0"]')];
    const alvo = e.shiftKey ? f[0] : f.at(-1);
    if (document.activeElement === alvo) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus(); }
  }
});

window.atualizar(estado);
