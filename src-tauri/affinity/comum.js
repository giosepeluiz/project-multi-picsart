// Roda dentro do Affinity, antes de ler.js e colocar.js. Adaptado de outro projeto do mesmo autor (MIT).
const { app } = require('/application.js');
const { Transform } = require('/geometry.js');

const doc = app.documents.current;
const identidade = () => ({ sessao: String(doc.sessionUuid || ''), titulo: String(doc.title || ''), caminho: String(doc.path || '') });

/** '' se a camada pode receber uma imagem dentro; senão, o motivo. */
function problema(n) {
  if (!n.isShapeNode && !n.isPolyCurveNode) return 'TIPO';
  try { if (n.artboardInterface && n.artboardInterface.isArtboardEnabled) return 'PRANCHETA'; } catch (e) { /* não é prancheta */ }
  try { if (![...n.curvesInterface.polyCurve].every((c) => c.isClosed)) return 'ABERTA'; } catch (e) { return 'TIPO'; }
  try { if (!n.isEditable) return 'BLOQUEADA'; } catch (e) { /* sem essa informação, segue */ }
  return '';
}

/**
 * Centro, tamanho e ângulo da forma na página, medidos pelo contorno.
 * O ângulo fica entre -45° e 45°, para a imagem não entrar deitada numa forma girada 90°.
 */
function medidas(n) {
  const m = n.baseToSpreadTransform;
  let angulo = Math.atan2(m.data[3], m.data[0]);
  angulo -= Math.round(angulo / (Math.PI / 2)) * Math.PI / 2;
  const reta = n.curvesInterface.polyCurve.clone();
  reta.transform(Transform.createRotate(-angulo).multiply(m));
  const b = reta.exactBoundingBox, x = b.x + b.width / 2, y = b.y + b.height / 2, c = Math.cos(angulo), s = Math.sin(angulo);
  return { cx: x * c - y * s, cy: x * s + y * c, angulo, largura: b.width, altura: b.height };
}

function filhos(n) {
  const lista = [];
  for (let c = n.firstChild; c; c = c.nextSibling) lista.push(c);
  return lista;
}
/** Imagem que o próprio app pôs nesta forma, se ainda estiver lá. */
const nossa = (n) => filhos(n).find((f) => f.isImageNode && DADOS.nossas.includes(identidade().sessao + '/' + f.nodeId)) || null;
