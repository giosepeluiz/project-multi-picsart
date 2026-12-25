// Exporta só o que está selecionado para o arquivo pedido. Não altera o documento nem o histórico dele.
const { FileExportOptions, FileExportArea } = require('/document.js');
const { Size } = require('/geometry.js');
const nos = doc ? [...doc.selection.nodes] : [];
if (!nos.length) throw new Error('SEM_SELECAO');
const caixas = nos.map((n) => n.getSpreadVisibleBox());
const lado = (p, d) => Math.max(...caixas.map((b) => b[p] + b[d])) - Math.min(...caixas.map((b) => b[p]));
const w = lado('x', 'width'), h = lado('y', 'height');
if (!(w > 0 && h > 0)) throw new Error('SEM_SELECAO');
// Desenho pequeno ganha definição, e página grande não vira um arquivo que o site recusa.
const escala = Math.min(Math.max(Math.max(w, h), DADOS.minimo), DADOS.maximo) / Math.max(w, h);
const px = (v) => Math.max(1, Math.round(v * escala));
doc.export(DADOS.caminho, FileExportOptions.createWithPresetName('PNG'), FileExportArea.createForSelection(doc.selection), new Size(px(w), px(h)));
return { largura: px(w), altura: px(h) };
