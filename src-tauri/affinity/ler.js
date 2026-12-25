// A forma selecionada agora, ou o motivo de não servir. Não altera nada.
if (!doc) return { motivo: 'SEM_DOCUMENTO' };
const nos = [...doc.selection.nodes];
const selecao = nos.length > 0;
const motivo = !selecao ? 'NADA' : nos.length > 1 ? 'VARIAS' : problema(nos[0]);
if (motivo) return { motivo, selecao };
const n = nos[0];
const base = { motivo: '', selecao, troca: !!nossa(n) };
if (!DADOS.completo) return base;

const m = medidas(n);
if (!(m.largura > 0 && m.altura > 0)) return { motivo: 'TIPO' };
// Contorno para a prévia, com o centro da forma no zero.
const curva = n.curvesInterface.polyCurve.clone();
curva.transform(Transform.createTranslate(-m.cx, -m.cy).multiply(n.baseToSpreadTransform));
const p = (q) => q.x.toPrecision(6) + ' ' + q.y.toPrecision(6);
let contorno = '', partes = 0;
for (const c of curva) {
  let inicio = true;
  for (const b of c.beziers) {
    if (++partes > 4000) break;
    contorno += (inicio ? 'M' + p(b.start) : '') + 'C' + p(b.c1) + ' ' + p(b.c2) + ' ' + p(b.end);
    inicio = false;
  }
  contorno += 'Z';
}
const mm = (v) => Math.round(v / doc.dpi * 254) / 10;
return Object.assign(base, {
  documento: identidade(), id: String(n.nodeId), angulo: m.angulo, largura: m.largura, altura: m.altura,
  mm: [mm(m.largura), mm(m.altura)], contorno: partes > 4000 ? '' : contorno,
});
