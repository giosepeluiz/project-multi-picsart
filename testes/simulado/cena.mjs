// Conversa com o Affinity de verdade, para os testes. Cria os próprios documentos, só mexe neles e fecha no fim.
import { ate } from './cdp.mjs';

const BASE = 'http://[::1]:6767';
const fluxo = (await fetch(BASE + '/sse').catch(() => { throw new Error('abra o Affinity com o MCP ligado'); })).body.pipeThrough(new TextDecoderStream()).getReader();
let destino = '', resto = '', n = 0;
const espera = new Map();
(async () => {
  for (;;) {
    const { value, done } = await fluxo.read();
    if (done) return;
    resto = (resto + value).replaceAll('\r', '');
    for (let i; (i = resto.indexOf('\n\n')) >= 0; resto = resto.slice(i + 2)) {
      const d = resto.slice(0, i).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (!destino) destino = d; else { const v = JSON.parse(d); espera.get(v.id)?.(v); }
    }
  }
})().catch(() => {});
await ate(() => destino, 'MCP');
const mandar = (method, params, id = ++n) => new Promise((ok) => { espera.set(id, ok); fetch(BASE + destino, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) }); });
const inicio = { capabilities: {}, clientInfo: { name: 'teste', version: '1' } };
await mandar('initialize', { protocolVersion: '2025-11-25', ...inicio });
fetch(BASE + destino, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' });
await mandar('tools/call', { name: 'read_sdk_documentation_topic', arguments: { filename: 'preamble' } });
export let sessao = '';
export const usarSessao = (s) => { sessao = s; };
/** Roda no Affinity. Recusa qualquer documento que não seja o do teste. */
export const af = async (corpo, livre = false) => {
  const guarda = livre ? '' : `if(!d||d.sessionUuid!=='${sessao}')throw new Error('outro documento');`;
  const script = `const {app}=require('/application.js');const d=app.documents.current;${guarda}
const {Document,NewDocumentOptions}=require('/document.js');const {Transform:T,Rectangle,Curve,PolyCurve}=require('/geometry.js');const {Shape,ShapeType}=require('/shapes.js');
const {ShapeNodeDefinition,PolyCurveNodeDefinition}=require('/nodes.js');const {AddChildNodesCommandBuilder:A,DocumentCommand:C}=require('/commands.js');const {Selection}=require('/selections.js');const {RasterFormat,Bitmap}=require('/rasterobject.js');
const no=x=>[...d.currentSpread.children.all].find(k=>k.userDescription===x);const filhos=k=>{const l=[];for(let c=k.firstChild;c;c=c.nextSibling)l.push(c);return l};
const sel=(...x)=>{d.selection=Selection.create(d,x.map(no))};
console.log('@@'+JSON.stringify((()=>{${corpo}})()??null));`;
  const r = await mandar('tools/call', { name: 'execute_script', arguments: { script } });
  const texto = r.result?.content?.map((c) => c.text).join('\n') ?? JSON.stringify(r);
  const l = texto.split('\n').find((x) => x.startsWith('@@'));
  if (!l) throw new Error('Affinity: ' + texto.slice(0, 400));
  return JSON.parse(l.slice(2));
};
export const criarCena = async (formato) => {
  sessao = await af(`const op=NewDocumentOptions.createDefault();op.rasterFormat=RasterFormat.${formato};const x=Document.createFromOptions(op);return x.sessionUuid`, true);
  await af(`const put=(def,n)=>{def.userDescription=n;const b=A.create();b.setInsertionTarget(d.currentSpread);b.addNode(def);const c=b.createCommand(false);d.executeCommand(c);return c.newNodes[0]};
const forma=(t,x,y,w,h,n)=>put(ShapeNodeDefinition.create(Shape.create(t),new Rectangle(x,y,w,h)),n);
const girar=(k,g)=>{const b=k.getSpreadBaseBox(),x=b.x+b.width/2,y=b.y+b.height/2;d.executeCommand(C.createTransform(Selection.create(d,k),T.createTranslate(x,y).multiply(T.createRotate(g)).multiply(T.createTranslate(-x,-y))))};
forma(ShapeType.Rectangle,100,100,900,300,'retangulo');forma(ShapeType.Ellipse,100,500,400,600,'elipse');
girar(forma(ShapeType.Rectangle,1300,600,700,300,'girada'),0.5);girar(forma(ShapeType.Rectangle,1300,1300,700,300,'girada90'),Math.PI/2);
const pc=PolyCurve.create();const c=Curve.createEllipse(new Rectangle(0,0,500,350));c.transform(T.createTranslate(300,1500).multiply(T.createRotate(0.3)));pc.addCurve(c);
put(PolyCurveNodeDefinition.create(pc,null,null,null,null),'curva');
const ab=PolyCurve.create();ab.addCurve(Curve.createLineXY(100,2500,900,2700));put(PolyCurveNodeDefinition.create(ab,null,null,null,null),'aberta');
forma(ShapeType.Rectangle,1300,2300,300,300,'bloqueada');d.executeCommand(C.createSetEditable(Selection.create(d,no('bloqueada')),false));return 1`);
};
/** Fecha só o documento do teste, mesmo com outro à frente: pode haver trabalho da pessoa aberto. */
export const fecharCena = () => af(`const x=[...app.documents.all].find(k=>k.sessionUuid==='${sessao}');if(x)x.closeAsync(()=>{});return !!x`, true);
