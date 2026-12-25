// Põe a imagem dentro da forma, recortada e girada com ela. Um comando só: um Ctrl+Z desfaz tudo.
// O fundo da forma não muda, por causa das imagens com transparência.
const { Selection } = require('/selections.js');
const { DocumentCommand, CompoundCommandBuilder, AddChildNodesCommandBuilder, InsertionMode } = require('/commands.js');
const { ImageNodeDefinition } = require('/nodes.js');
const { Bitmap } = require('/rasterobject.js');

/** Recorta copiando os pixels, sem comprimir de novo. */
function recortada(img, [x, y, w, h]) {
  const px = Math.round(x * img.width), py = Math.round(y * img.height);
  const width = Math.min(img.width - px, Math.max(1, Math.round(w * img.width))), height = Math.min(img.height - py, Math.max(1, Math.round(h * img.height)));
  if (width === img.width && height === img.height) return img;
  const parte = Bitmap.create(width, height, img.format);
  // O retângulo é o do destino; os dois últimos números são o canto na origem.
  img.copyTo(parte, { x: 0, y: 0, width, height }, px, py);
  return parte;
}

const agora = doc && identidade(), antes = DADOS.documento;
if (!agora || Object.keys(antes).some((k) => agora[k] !== antes[k])) throw new Error('DOCUMENTO_MUDOU');
// Vale a forma mostrada na prévia, mesmo que a seleção tenha mudado.
const mesma = (n) => String(n.nodeId) === DADOS.forma;
let forma = [...doc.selection.nodes].find(mesma);
if (!forma) for (const sp of doc.spreads) if ((forma = [...sp.children.all].find(mesma))) break;
if (!forma) throw new Error('FORMA_SUMIU');
const motivo = problema(forma);
if (motivo) throw new Error('FORMA_' + motivo);

// Uma imagem em formato de cor diferente do documento é recusada (COMMAND_FAILED): carrega já no dele.
const inteira = Bitmap.loadFromFile(DADOS.caminho, doc.format);
const { corte, giro, espelho, livre } = DADOS.edicao;
const img = recortada(inteira, corte);
const m = medidas(forma);
const caixa = { x: -m.largura / 2, y: -m.altura / 2, w: m.largura, h: m.altura }, tamanho = { w: img.width, h: img.height };
const e = livre ? posicionar(livre, caixa, tamanho, giro) : encaixar(DADOS.ajuste, caixa, tamanho, giro);
const def = ImageNodeDefinition.create(img.format);
def.bitmap = img;
def.userDescription = DADOS.nome;
def.transform = Transform.createTranslate(m.cx, m.cy).multiply(Transform.createRotate(m.angulo))
  .multiply(Transform.createTranslate(e.cx, e.cy)).multiply(Transform.createRotate(giro))
  .multiply(Transform.createScale((espelho[0] ? -1 : 1) * e.w / img.width, (espelho[1] ? -1 : 1) * e.h / img.height))
  .multiply(Transform.createTranslate(-img.width / 2, -img.height / 2));

const jaEstavam = filhos(forma).map((n) => String(n.nodeId));
const antiga = nossa(forma);
const b = AddChildNodesCommandBuilder.create();
b.setInsertionTarget(antiga || forma);
// "AtBack" é o fim da lista de camadas: fica por cima do que já está na forma.
b.setInsertionMode(antiga ? InsertionMode.Behind : InsertionMode.Inside_AtBack);
b.addImageNode(def);
const lote = CompoundCommandBuilder.create();
lote.addCommand(b.createCommand(false));
if (antiga) lote.addCommand(DocumentCommand.createDeleteSelection(Selection.create(doc, antiga)));
doc.executeCommand(lote.createCommand());
const nova = filhos(forma).find((n) => n.isImageNode && !jaEstavam.includes(String(n.nodeId)));
if (!nova) { doc.undo(); throw new Error('IMAGEM_NAO_ENTROU'); }
return { imagem: agora.sessao + '/' + nova.nodeId, trocada: !!antiga };
