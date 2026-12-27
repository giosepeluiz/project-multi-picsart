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
let arquivo = null;   // resumo do arquivo escolhido, à espera de confirmar
let sinc = await invocar('sincronia_ver').catch(() => ({ querida: false, aparelhos: [] }));
let troca = { fase: '', nome: '' }; // última troca de dados com um celular
let convite = null;   // código e desenho do QR code na tela

// ---------- Textos ----------
const idiomaEmUso = () => resolver(estado.idioma);
const t = (chave, v) => traduzir(idiomaEmUso(), 'app', chave, v);
document.querySelectorAll('[data-icone]').forEach((i) => i.style.setProperty('--i', `url(icones/${i.dataset.icone}.svg)`));

const recado = (texto = '', erro = false) => { $('#recado').textContent = texto; $('#recado').classList.toggle('erro', erro); };
const chamar = async (comando, args) => {
  recado();
  try { return await invocar(comando, args); } catch (e) { recado(t('erro_' + e) || t('erro_interno'), true); return undefined; }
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
  // Versão nova: só um ponto no botão, sem interromper. Ele leva direto à novidade.
  const nova = ['nova', 'pronta'].includes(estado.atualizacao?.fase);
  if (nova && !$('#abrir-config').matches('.tem-nova')) categoria = 'atualizacoes';
  $('#abrir-config').classList.toggle('tem-nova', nova);
  $('#abrir-config').title = $('#abrir-config').ariaLabel = t('configuracoes') + (nova ? '. ' + t('haNova') : '');
  $('#barra').style.setProperty('--cor', CORES[estado.ativa - 1]);
};
/** Ícone da barra: gira enquanto troca dados e, no fim, mostra um certo ou uma exclamação. */
const desenharSinal = () => {
  const b = $('#sinal-sincronia');
  b.hidden = !sinc.querida || !sinc.aparelhos.length;
  b.className = 'icone ' + troca.fase;
  b.title = b.ariaLabel = troca.fase ? t({ andando: 'sincroniaAndando', certa: 'sincroniaCerta', erro: 'sincroniaErro' }[troca.fase], { nome: troca.nome }) : t('sincroniaPronta');
  b.replaceChildren(icone({ certa: 'sincronizar-certo', erro: 'sincronizar-erro' }[troca.fase] || 'sincronizar'));
};
const verSincronia = async () => {
  sinc = await invocar('sincronia_ver').catch(() => sinc);
  desenharSinal();
  if (!$('#fundo').hidden && !$('#painel').hidden && categoria === 'sincronizacao') desenharPainel();
};
/** Chamada pelo app: um celular entrou ou saiu, ou uma troca de dados começou ou terminou. */
window.sincroniaMudou = async ({ fase, nome } = {}) => {
  if (fase) troca = { fase, nome };
  const antes = sinc.aparelhos.map((a) => a.id);
  await verSincronia();
  const novo = sinc.aparelhos.find((a) => !antes.includes(a.id));
  if (novo && convite) { convite = null; desenharPainel(); recado(t('conectado', { nome: novo.nome })); }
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
  desenharSinal();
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

const interruptor = (chave) => el('div', { className: 'linha' },
  el('div', {}, el('b', { id: 'nome-' + chave }, t(chave)), el('p', {}, t(chave + 'Dica'))),
  el('button', { id: chave, className: 'interruptor', role: 'switch', 'aria-labelledby': 'nome-' + chave, ariaChecked: String(estado[chave] === 'sim'), onclick: () => chamar('definir', { chave, valor: estado[chave] === 'sim' ? 'nao' : 'sim' }) }));

const exportar = async (conta) => { if (await chamar('exportar', { conta })) recado(t('exportado')); };
const escolherArquivo = async () => { arquivo = (await chamar('importar_abrir')) || null; desenharPainel(); };
const importar = async (conta, preferencias) => {
  const n = await chamar('importar', { conta, preferencias });
  arquivo = null;
  desenharPainel();
  if (n === undefined) return;
  recado(t(n ? 'importado' : 'importadoNada', { n }), !n);
};
const largarArquivo = () => { if (arquivo) { arquivo = null; invocar('importar_desistir').catch(() => {}); } };
/** Interruptor que não é uma preferência comum. */
const ligaDesliga = (id, nome, dica, ligada, aoMudar) => el('div', { className: 'linha' },
  el('div', {}, el('b', { id: 'nome-' + id }, nome), ...(dica ? [el('p', {}, dica)] : [])),
  el('button', { id, className: 'interruptor', role: 'switch', 'aria-labelledby': 'nome-' + id, ariaChecked: String(ligada), onclick: (e) => { const sim = e.currentTarget.ariaChecked !== 'true'; e.currentTarget.ariaChecked = String(sim); aoMudar(sim); } }));

// ---------- Sincronização ----------
const quando = (ms) => new Date(ms).toLocaleString(idiomaEmUso(), { dateStyle: 'short', timeStyle: 'short' });
const convidar = async () => {
  const c = await chamar('sincronia_convidar');
  if (!c) return;
  convite = { ...c, ate: Date.now() + c.segundos * 1000 };
  await verSincronia();
};
const desistir = () => { if (convite) { convite = null; invocar('sincronia_cancelar').catch(() => {}); } };
const falta = () => { const s = Math.max(0, Math.ceil((convite.ate - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => {
  if (!convite) return;
  if (convite.ate <= Date.now()) { desistir(); if (!$('#fundo').hidden && categoria === 'sincronizacao') { desenharPainel(); recado(t('codigoVenceu'), true); } return; }
  const v = $('#vale');
  if (v) v.textContent = t('codigoVale', { tempo: falta() });
}, 1000);
const desenhoQr = ({ lado, desenho }) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `-3 -3 ${lado + 6} ${lado + 6}`);
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', t('qrDescricao'));
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', desenho);
  s.append(p);
  return s;
};
const liberar = async (id, forcar) => {
  const livre = await chamar('liberar', { id, forcar });
  ocupadaConta = livre === false ? id : null;
  if (livre) recado(t('liberada'));
  desenharPainel();
};
const contaOuTodas = (id, todas) => el('select', { id, ariaLabel: t('contas') }, el('option', { value: '' }, todas), ...estado.contas.map((c) => el('option', { value: c.id }, nomeDe(c))));

const DESENHOS = { aparencia: 'aparencia', downloads: 'baixar-original', contas: 'contas', dados: 'dados', sincronizacao: 'sincronizar', privacidade: 'privacidade', atualizacoes: 'recarregar', sobre: 'info' };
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
        el('button', { className: 'pilula', onclick: () => { confirmar = c.id; levarPara = ''; desenharPainel(); } }, icone('excluir'), t('remover')));
    }),
    escolha('memoria', [['15', t('minutos', { n: 15 })], ['30', t('minutos', { n: 30 })], ['60', t('minutos', { n: 60 })], ['nunca', t('nunca')]]),
  ],
  dados: () => [
    el('p', { className: 'cinza' }, t('dadosDica')),
    el('div', { className: 'linha' }, el('div', {}, el('b', {}, t('exportar')), el('p', {}, t('exportarDica'))), contaOuTodas('conta-exportar', t('todasContas')),
      el('button', { className: 'pilula', onclick: () => exportar(Number($('#conta-exportar').value) || null) }, t('exportar'))),
    ...(arquivo ? [
      el('div', { className: 'escolhido', role: 'group', ariaLabel: t('importar') },
        el('b', {}, t('importar')), el('p', { role: 'status' }, t('arquivoTem', arquivo)),
        el('div', { className: 'linha' }, el('label', { htmlFor: 'conta-importar' }, t('importarPara')), contaOuTodas('conta-importar', t('mesmoLugar'))),
        ...(arquivo.preferencias ? [ligaDesliga('trazer', t('trazerPreferencias'), '', true, () => {})] : []),
        el('div', { className: 'acoes' },
          el('button', { className: 'pilula', onclick: () => { largarArquivo(); desenharPainel(); } }, t('cancelar')),
          el('button', { id: 'importar-ja', className: 'pilula destaque', onclick: () => importar(Number($('#conta-importar').value) || null, $('#trazer')?.ariaChecked === 'true') }, t('importar')))),
    ] : [el('div', { className: 'linha' }, el('div', {}, el('b', {}, t('importar')), el('p', {}, t('importarDica'))), el('button', { id: 'escolher-arquivo', className: 'pilula', onclick: escolherArquivo }, t('escolherArquivo')))]),
    confirmar === 'tudo'
      ? el('div', { className: 'linha confirma', role: 'alertdialog' }, el('p', {}, t('confirmaApagarTudo')),
        el('button', { className: 'pilula', onclick: () => exportar(null) }, t('exportarAntes')),
        el('button', { className: 'pilula', onclick: () => { confirmar = null; desenharPainel(); } }, t('cancelar')),
        el('button', { className: 'pilula perigo', onclick: (e) => { e.target.disabled = true; chamar('apagar_tudo'); } }, t('apagarTudo')))
      : el('div', { className: 'linha' }, el('div', {}, el('b', {}, t('apagarTudo')), el('p', {}, t('apagarTudoDica'))),
        el('button', { id: 'apagar-tudo', className: 'pilula', onclick: () => { confirmar = 'tudo'; desenharPainel(); } }, icone('excluir'), t('apagar'))),
  ],
  sincronizacao: () => [
    ligaDesliga('sincronia', t('sincroniaLigada'), t('sincroniaLigadaDica'), sinc.querida, async (sim) => { if (!sim) desistir(); await chamar('sincronia_ligar', { ligada: sim }); await verSincronia(); }),
    ...(sinc.querida ? [
      convite ? el('div', { className: 'convite' }, desenhoQr(convite),
        el('div', {}, el('ol', {}, ...t('conectarComo').split('|').map((p) => el('li', {}, p))),
          el('output', { id: 'codigo' }, convite.codigo.match(/.{5}/g).join(' ')),
          el('p', { id: 'vale', className: 'cinza' }, t('codigoVale', { tempo: falta() })),
          el('button', { className: 'pilula', onclick: () => { desistir(); desenharPainel(); } }, t('cancelar'))))
        : el('button', { id: 'conectar-celular', className: 'pilula destaque', onclick: convidar }, icone('celular'), t('conectarCelular')),
      ...(sinc.aparelhos.length ? [el('h2', {}, t('conectados'))] : []),
      ...sinc.aparelhos.map((a) => (confirmar === 'aparelho-' + a.id
        ? el('div', { className: 'linha confirma', role: 'alertdialog' }, el('p', {}, t('confirmaDesconectar', { nome: a.nome })),
          el('button', { className: 'pilula', onclick: () => { confirmar = null; desenharPainel(); } }, t('cancelar')),
          el('button', { className: 'pilula perigo', onclick: async () => { confirmar = null; await chamar('sincronia_esquecer', { id: a.id }); await verSincronia(); } }, t('desconectar')))
        : el('div', { className: 'linha aparelho' }, icone('celular'), el('div', {}, el('b', {}, a.nome), el('p', {}, a.visto_em ? t('sincronizouEm', { data: quando(a.visto_em) }) : t('nuncaSincronizou'))),
          el('button', { className: 'pilula', onclick: () => { confirmar = 'aparelho-' + a.id; desenharPainel(); } }, t('desconectar'))))),
      el('p', { className: 'cinza', style: 'margin-top:16px' }, t('redeDica')),
    ] : []),
  ],
  atualizacoes: () => {
    const a = estado.atualizacao, v = { v: a.versao, p: a.porcento };
    const botao = {
      nova: ['baixarVersao', 'atualizacao_aplicar'], pronta: ['reiniciar', 'atualizacao_aplicar'], falhou: ['tentarDeNovo', 'atualizacao_procurar'],
    }[a.fase] || ['procurarVersao', 'atualizacao_procurar'];
    const andando = a.fase === 'procurando' || a.fase === 'baixando';
    return [
      el('div', { className: 'versao ' + a.fase }, icone(a.versao ? 'baixar-original' : 'recarregar'),
        el('div', {}, el('b', { role: 'status' }, t('fase_' + a.fase, v)),
          ...(a.incompleta ? [el('p', { className: 'cinza' }, t('incompleta', { v: a.incompleta }))] : []),
          el('p', { className: 'cinza' }, [t('instaladaEm', { v: a.atual }), ...(a.procurou ? [t('procurouEm', { data: new Date(a.procurou).toLocaleString(idiomaEmUso(), { dateStyle: 'short', timeStyle: 'short' }) })] : [])].join(' · ')),
          ...(a.fase === 'baixando' ? [el('progress', { max: 100, value: a.porcento, ariaLabel: t('fase_baixando', v) })] : [])),
        ...(andando ? [] : [el('button', { id: 'botao-versao', className: 'pilula' + (a.fase === 'pronta' || a.fase === 'nova' ? ' destaque' : ''), onclick: () => chamar(botao[1]) }, t(botao[0]))])),
      ...(a.versao && a.notas && a.fase !== 'falhou' ? [el('h2', {}, t('novidades')), el('p', { className: 'notas' }, a.notas)] : []),
      interruptor('atualizar'),
    ];
  },
  privacidade: () => t('politica').split('\n').map((p) => el('p', {}, p)),
  sobre: () => {
    const corpo = el('div');
    invocar('tecnicas').then((i) => {
      const versao = `${i.versao} (beta)`;
      const linhas = [
        [t('aplicativo'), `Multi PicsArt ${versao}`], [t('tipo'), t(i.tipo, { s: i.sistema })], ['Framework', `Tauri ${i.tauri}`],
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
  $('#categorias').replaceChildren(...Object.keys(TELAS).filter((c) => c !== 'atualizacoes' || estado.atualizacao).map((c) => el('button', { role: 'tab', ariaSelected: String(c === categoria), onclick: () => { categoria = c; confirmar = ocupadaConta = null; largarArquivo(); recado(); desenharPainel(); $('#corpo').scrollTop = 0; } }, icone(DESENHOS[c]), t(c))));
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
  largarArquivo();
  desistir();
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
$('#sinal-sincronia').onclick = () => { categoria = 'sincronizacao'; if ($('#fundo').hidden) abrirPainel(); else desenharPainel(); };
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
