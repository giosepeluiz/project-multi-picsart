// Janela Aplicar no Affinity: lê a forma, mostra o editor e manda o resultado.
import { $, el, icone, invocar, magia } from './comum.js';
import { criarEditor } from './editor.js';

const MODOS = ['preencher', 'caber', 'esticar'];
const PROPORCOES = [['livre', null], ['forma', 'forma'], ['original', 'original'], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]];
let t, fechar, editor;
let dados = null;    // forma lida no Affinity
let foto = '';       // miniatura da imagem
let erro = '';
let ocupada = false; // aplicando
let iniciada = false; // já recebeu o último ajuste usado
let vez = 0;

const porcento = (v) => (v > 0 && v < .01 ? '<1' : Math.round(v * 100));
const numero = (v) => v.toLocaleString(document.documentElement.lang);

// ---------- Barra de ferramentas ----------
// [nome, ícone, ação, atalho, situação que acende, situação que habilita]
const grupos = () => [
  [['desfazerEdicao', 'desfazer', () => editor.desfazer(), 'Ctrl+Z', null, 'desfaz'], ['refazerEdicao', 'refazer', () => editor.refazer(), 'Ctrl+Y', null, 'refaz']],
  [['afastar', 'zoom-menos', () => editor.zoom(1 / 1.25)], ['ajustarTela', null, () => editor.enquadrar(), 'Ctrl+0'], ['aproximar', 'zoom-mais', () => editor.zoom(1.25)]],
  [['recortar', 'recortar', () => (editor.recortando() ? editor.sairDoRecorte(true) : editor.recortar()), 'C', 'recortando']],
  [['girarEsquerda', 'girar-esquerda', () => editor.girar(-90)], ['angulo'], ['girarDireita', 'girar-direita', () => editor.girar(90), 'R']],
  [['espelharH', 'espelhar-h', () => editor.espelhar(0), 'H', 'espelhoH'], ['espelharV', 'espelhar-v', () => editor.espelhar(1), 'V', 'espelhoV']],
  [['endireitar', 'endireitar', () => editor.endireitar(), null, null, 'inclinada'], ['centralizar', 'centralizar', () => editor.centralizar()]],
  [['recomecar', 'recomecar', () => editor.recomecar(), null, null, 'mexida']],
];
const montarFerramentas = () => {
  $('#ferramentas').replaceChildren(...grupos().map((g) => el('div', { className: 'grupo' }, ...g.map(([nome, desenho, acao]) => {
    if (nome === 'angulo') return el('label', { className: 'angulo' }, el('input', { id: 'angulo', type: 'text', inputMode: 'decimal', autocomplete: 'off', onfocus: (e) => e.target.select(), onchange: (e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(v)) editor.angulo(v); desenharAffinity(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } } }));
    const b = el('button', { type: 'button', className: desenho ? 'icone' : 'icone valor', onclick: acao }, ...(desenho ? [icone(desenho)] : []));
    b.dataset.ferramenta = nome;
    return b;
  }))));
};
const desenharFerramentas = (pronta) => {
  const s = editor.situacao(), corte = editor.recortando();
  const aceso = { recortando: !!corte, espelhoH: s.espelho[0], espelhoV: s.espelho[1] };
  for (const [nome, , , atalho, acende, habilita] of grupos().flat()) {
    if (nome === 'angulo') {
      const c = $('#angulo');
      c.ariaLabel = c.title = t('angulo');
      c.disabled = !pronta || ocupada || !!corte;
      if (document.activeElement !== c) c.value = numero(s.giro) + '°';
      continue;
    }
    const b = $(`[data-ferramenta=${nome}]`);
    b.title = t(nome) + (atalho ? ` (${atalho})` : '');
    b.ariaLabel = t(nome);
    if (acende) b.ariaPressed = String(aceso[acende]);
    // Durante o recorte, só o zoom e o próprio recorte.
    b.disabled = !pronta || ocupada || (!!corte && !['afastar', 'aproximar', 'ajustarTela', 'recortar'].includes(nome)) || (!!habilita && !s[habilita]);
    if (nome === 'ajustarTela') b.textContent = Math.round(s.zoom * 100) + '%';
  }
};

// ---------- Desenho da janela ----------
export const desenharAffinity = () => {
  const pronta = dados?.motivo === '', corte = pronta && editor.recortando();
  $('#titulo-affinity').textContent = t(corte ? 'recortarTitulo' : dados?.troca ? 'alterarTitulo' : 'ajusteTitulo');
  $('#previa').ariaLabel = t('previaForma');
  $('#ferramentas').ariaLabel = t('ferramentas');
  desenharFerramentas(pronta);
  $('#modos').ariaLabel = t('ajusteImagem');
  if ($('#modos').childElementCount !== MODOS.length) {
    $('#modos').replaceChildren(...MODOS.map((m) => el('label', { className: 'modo' },
      el('input', { type: 'radio', name: 'modo', value: m, onchange: () => { erro = ''; editor.ajustar(m); } }), el('b'), el('small'))));
    $('#proporcoes').replaceChildren(...PROPORCOES.map(([nome, valor]) => el('button', { type: 'button', className: 'ficha', onclick: () => editor.proporcao(nome, valor) })));
  }
  for (const l of $('#modos').children) {
    const [campo, nome, dica] = l.children;
    campo.checked = editor.modo === campo.value;
    nome.textContent = t(campo.value); dica.textContent = t(campo.value + 'Dica');
  }
  $('#modos').hidden = !!corte;
  $('#proporcoes').hidden = !corte;
  $('#proporcoes').ariaLabel = t('proporcao');
  if (corte) [...$('#proporcoes').children].forEach((b, i) => { const n = PROPORCOES[i][0]; b.textContent = n.includes(':') ? n : t('p_' + n); b.ariaPressed = String(n === corte.nome); });

  let texto = '', medida = '';
  if (corte) { texto = t('recorteDica'); medida = t('medidaRecorte', { l: numero(corte.w), a: numero(corte.h) }); } else if (pronta) {
    const e = editor.medidas();
    const partes = [['efeitoCorte', e.corte], ['efeitoSobra', e.sobra], ['efeitoDistorce', e.distorcao - 1]].filter(([, v]) => v > .001).map(([k, v]) => t(k, { n: porcento(v) }));
    texto = partes.join(' ') || t('efeitoExato');
    medida = `${t('medidaForma', { l: numero(dados.mm[0]), a: numero(dados.mm[1]) })} · ${t('resolucao', { n: numero(Math.round(e.ppi)) })}`;
  }
  $('#medida').textContent = medida;
  $('#dica-previa').textContent = pronta && !corte ? t('dicaPrevia') : '';
  // As estrelas cobrem a prévia enquanto a forma, a miniatura ou a aplicação não terminam.
  $('#carga').hidden = !!erro || !(ocupada || !dados || (pronta && !foto));
  $('#carga p').textContent = t(ocupada ? 'aplicando' : dados ? 'preparandoPrevia' : 'lendoForma');
  $('#efeito').textContent = erro ? t('erro_' + erro) || t('erro_interno') : !dados ? '' : pronta ? texto : t('forma_' + dados.motivo);
  $('#efeito').classList.toggle('erro', !!erro || (!!dados && !pronta));
  $('#aplicar').disabled = !pronta || ocupada;
  $('#aplicar').textContent = t(corte ? 'concluirRecorte' : ocupada && pronta ? 'aplicando' : dados?.troca ? 'alterar' : 'aplicar');
};

// ---------- Conversa com o app ----------
const ler = async () => {
  const esta = ++vez;
  try {
    const novo = await invocar('affinity_forma');
    if (esta !== vez) return;
    if (!iniciada && novo.ajuste) { editor.abrir(novo.ajuste); iniciada = true; }
    dados = novo; erro = '';
  } catch (e) { if (esta !== vez) return; dados = null; erro = e; }
  editor.usarForma(dados?.motivo === '' ? dados : null);
  editor.usarFoto(foto);
  desenharAffinity();
};

export const abrirAffinity = async () => {
  dados = null; foto = ''; erro = ''; ocupada = iniciada = false;
  editor.abrir('preencher');
  desenharAffinity();
  const previa = invocar('affinity_previa').then((f) => { foto = f; editor.usarFoto(f); desenharAffinity(); }, (e) => { erro = e; desenharAffinity(); });
  await ler();
  $('#modos input:checked')?.focus();
  await previa;
};

const aplicar = async () => {
  if (editor.recortando()) { editor.sairDoRecorte(true); return; }
  if (ocupada || dados?.motivo !== '') return;
  ocupada = true; erro = ''; vez++;
  editor.travar(true);
  desenharAffinity();
  try {
    await invocar('affinity_aplicar', { ajuste: editor.ajuste(), edicao: editor.edicao() });
    await fechar();
  } catch (e) {
    ocupada = false;
    editor.travar(false);
    // Mostra a forma como está agora, sem apagar o motivo da falha.
    if (e === 'affinity_documento' || e === 'affinity_forma') await ler();
    erro = e;
    desenharAffinity();
  }
};
const cancelar = () => { if (ocupada) return; if (editor.recortando()) editor.sairDoRecorte(false); else fechar(); };

export const prepararAffinity = (traduzir, aoFechar) => {
  t = traduzir; fechar = aoFechar;
  $('.palco').append(magia('carga'));
  montarFerramentas();
  editor = criarEditor($('#previa'), () => { erro = ''; desenharAffinity(); });
  $('#ajuste').addEventListener('submit', (e) => { e.preventDefault(); aplicar(); });
  $('#cancelar-affinity').onclick = cancelar;
  $('#affinity').addEventListener('keydown', (e) => {
    // Esc sai primeiro do recorte. Durante a aplicação, não fecha.
    if (e.key === 'Escape') { e.stopPropagation(); cancelar(); return; }
    if (dados?.motivo !== '' || ocupada || e.target.id === 'angulo' || e.altKey) return;
    const k = e.key.toLowerCase();
    const acao = e.ctrlKey
      ? { z: () => (e.shiftKey ? editor.refazer() : editor.desfazer()), y: () => editor.refazer(), 0: () => editor.enquadrar() }[k]
      : editor.recortando() ? { c: aplicar }[k] : { c: () => editor.recortar(), r: () => editor.girar(e.shiftKey ? -90 : 90), h: () => editor.espelhar(0), v: () => editor.espelhar(1) }[k];
    if (acao) { e.preventDefault(); acao(); }
  });
  // Voltou do Affinity: a seleção pode ser outra.
  addEventListener('focus', () => { if (!$('#affinity').hidden && !$('#fundo').hidden && !ocupada) ler(); });
};
