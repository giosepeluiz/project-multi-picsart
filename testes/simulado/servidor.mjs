// Site simulado com os identificadores do PicsArt, para testar sem gastar créditos nem tocar no site real.
// Uso: node servidor.mjs <pasta-com-cert-e-imagens> <porta>
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

const [pasta, porta] = [process.argv[2], Number(process.argv[3] || 8443)];
const ler = (n) => fs.readFileSync(path.join(pasta, n));
const IMAGENS = { grande: ['grande.jpg', 'image/jpeg'], alfa: ['alfa.png', 'image/png'], falso: ['falso.jpg', 'image/jpeg'], cortado: ['grande.jpg', 'image/jpeg'] };

const arquivos = () => Object.entries(IMAGENS).map(([id, [f]]) => ({
  id, name: id === 'grande' ? '../bancada ação' : id, sourceUrl: `https://gcdn.picsart.com/orig/${id}`,
  sizeInBytes: ler(f).length + (id === 'cortado' ? 7 : 0),
  preview: { url: `https://gcdn.picsart.com/previa/${id}?type=webp&to=min&r=480`, width: 720, height: 480 },
}));

// Campo de geração como o do site: o estado só existe no React, a lista curta não tem todos os modelos,
// cada modelo tem as suas opções e tudo volta ao padrão do site a cada abertura.
const GERACAO = `
const T=i=>q('[data-testid="'+i+'"]');
const MODELOS={'gemini-nano-banana-3':['Nano Banana 3',{resolution:['1K','2K','4K','8K'],aspectRatio:['16:9','1:1','3:4','auto']},{thinkingLevel:['minimal','medium','high'],task:['auto','upscale'],background:['auto','opaque','transparent']}],
 'gemini-3.1-flash-image':['Nano Banana 2',{resolution:['1K','2K','4K'],aspectRatio:['16:9','1:1','auto']},{thinkingLevel:['minimal','high']}],
 'raro-v4':['Modelo Raro',{resolution:['1K','2K'],aspectRatio:['16:9','1:1']},{}]};
let modo='video',modelo='gemini-3.1-flash-image',ctx={prompt:'',count:1},janela='',avancado=false;
const barra=T('prompt-bar-v2');
const raiz={stateNode:{}};const velha={stateNode:barra,return:raiz,memoizedProps:{children:[{props:{context:{prompt:'VELHO',count:9}}}]}};const fibra={stateNode:barra,return:raiz};
raiz.child=fibra;raiz.stateNode.current=raiz;barra.__reactFiber$teste=velha;
const trocar=m=>{modelo=m;const d={...MODELOS[m][1],...MODELOS[m][2]};const n={prompt:ctx.prompt,count:ctx.count};for(const k in d)n[k]=d[k].includes(ctx[k])?ctx[k]:d[k][0];ctx=n};
const desenha=()=>{fibra.memoizedProps={children:[null,[{props:{children:{props:{context:ctx}}}}]]};
 history.replaceState(0,'','?model='+(modo=='image'?modelo:'seedance')+'&mode='+modo);
 for(const m of ['video','image'])T('mode-tab-'+m).setAttribute('aria-selected',modo==m);
 T('model-selector').textContent=MODELOS[modelo]?.[0]||modelo;T('spec-params').textContent=ctx.resolution+' '+ctx.aspectRatio;T('count-value').textContent=ctx.count;
 const J=q('#janela');J.replaceChildren();
 if(janela=='opcoes'){J.innerHTML='<div id=pop data-testid=settings-popover></div>';const p=J.firstChild;
  const grupo=(pre,o)=>{for(const k in o)for(const v of o[k]){const b=document.createElement('button');b.dataset.testid=pre+'-option-'+k+'-'+v;b.setAttribute('aria-pressed',ctx[k]==v);b.textContent=v;b.onclick=()=>setTimeout(()=>{ctx={...ctx,[k]:v};desenha()},20);p.append(b)}};
  grupo('settings',MODELOS[modelo][1]);const a=document.createElement('button');a.dataset.testid='settings-advanced-toggle';a.setAttribute('aria-expanded',avancado);a.textContent='Advanced';a.onclick=()=>{avancado=!avancado;desenha()};p.append(a);if(avancado)grupo('advanced',MODELOS[modelo][2])}
 if(janela=='modelos'){J.innerHTML='<div id=modelos data-testid=model-dropdown><input data-testid=model-dropdown-search><div></div></div>';const l=J.querySelector('#modelos>div'),i=J.querySelector('input');
  const lista=()=>{l.replaceChildren();for(const m in MODELOS){if(i.value?!MODELOS[m][0].toLowerCase().includes(i.value.toLowerCase()):m=='raro-v4')continue;const d=document.createElement('div');d.id='model-dropdown-row-'+m;d.innerHTML='<button data-testid=model-card></button>';d.firstChild.textContent=MODELOS[m][0];d.firstChild.onclick=()=>{janela='';setTimeout(()=>{trocar(m);desenha()},60)};l.append(d)}};i.oninput=lista;lista()}
};
trocar(modelo);desenha();
for(const m of ['video','image'])T('mode-tab-'+m).onclick=()=>{modo=m;desenha()};
const abre=n=>()=>{janela=janela==n?'':n;avancado=false;desenha()};T('spec-params').onclick=abre('opcoes');T('model-selector').onclick=abre('modelos');
T('count-increment').onclick=()=>{ctx={...ctx,count:Math.min(4,ctx.count+1)};desenha()};T('count-decrement').onclick=()=>{ctx={...ctx,count:Math.max(1,ctx.count-1)};desenha()};
const E=T('prompt-editor');const leu=()=>{ctx={...ctx,prompt:E.innerText};desenha()};E.oninput=leu;
E.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));leu()};
window.gerados=[];T('generate-button').onclick=e=>{gerados.push(e.isTrusted)};
`;

const PAGINA = `<!doctype html><meta charset=utf-8><title>simulado</title>
<style>body{background:#121212;color:#fff;font:14px sans-serif;margin:0;display:flex;gap:16px}img{display:block}.painel{width:260px}#barra{border:1px solid #444;padding:12px;width:600px}#editor{min-height:40px;white-space:pre-wrap}#pop,#modelos{border:1px solid #555;padding:8px}.l{display:flex}</style>
<nav><button data-testid="boards-sidebar-profile-button"><span data-testid="avatar-image"></span><span id=quem></span></button>
<p><input id=u placeholder=nome><button id=entrar>Entrar</button>
<p id=grade></p><a id=fora href="https://accounts.google.com/o/oauth2/auth">Google</a></nav>
<div><div data-testid=prompt-panel-shell><div data-testid=prompt-bar-v2 id=barra>
<div data-testid=prompt-editor id=editor contenteditable=plaintext-only role=textbox></div>
<div><button data-testid=mode-tab-video role=tab aria-selected=true>Video</button><button data-testid=mode-tab-image role=tab aria-selected=false>Image</button>
<button data-testid=model-selector></button><button data-testid=spec-params></button><button data-testid=count-decrement>-</button><span data-testid=count-value></span><button data-testid=count-increment>+</button>
<button data-testid=generate-button>Generate</button></div></div></div><div id=janela></div><div id=visor></div></div>
<script nonce=x>
const q=s=>document.querySelector(s);
const c=()=>document.cookie.match(/u=([^;]+)/)?.[1];
const pinta=()=>{q('#quem').textContent=c()?'@'+c():''};pinta();
q('#entrar').onclick=()=>{document.cookie='u='+q('#u').value+';max-age=9999999;path=/;secure';pinta()};
${GERACAO}
fetch('https://api.picsart.com/gw-v2/cloud-storage/v1/me/files').then(r=>r.json()).then(j=>{
 for(const f of [...j.response,{id:'desconhecida',preview:{url:'https://gcdn.picsart.com/previa/desconhecida?r=480'}}]){
  const i=new Image(120,80);i.src=f.preview.url;i.id='g-'+f.id;q('#grade').append(i);
  i.onclick=()=>{q('#visor').innerHTML='<div class=l><img id=aberta draggable=false width=540 height=360><div class=painel><div class=l><button data-testid=generation-download>Download</button><button data-testid=generation-use-menu>Use</button></div></div></div>';
   q('#aberta').src=f.preview.url.replace('r=480','r=1440');};
 }});
</script>`;

https.createServer({ key: ler('chave.pem'), cert: ler('cert.pem') }, (req, res) => {
  const host = req.headers.host.split(':')[0];
  const cors = { 'access-control-allow-origin': '*' };
  const p = req.url.split('?')[0].split('/').filter(Boolean);
  if (req.headers.cookie && p[0] === 'orig') console.log('COOKIE ENVIADO AO BUSCAR ORIGINAL');
  if (host === 'api.picsart.com') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify({ response: arquivos() })); }
  if (host === 'gcdn.picsart.com' && p[0] === 'orig') { const [f, t] = IMAGENS[p[1]]; console.log('orig', p[1]); res.writeHead(200, { ...cors, 'content-type': t }); return res.end(ler(f)); }
  if (host === 'gcdn.picsart.com') { res.writeHead(200, { ...cors, 'content-type': 'image/png' }); return res.end(ler('previa.png')); }
  // Política parecida com a de um site real: bloqueia estilo e conexão de fora.
  res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'; script-src 'nonce-x'; style-src 'self' 'unsafe-inline'; img-src https://*.picsart.com; connect-src https://*.picsart.com" });
  res.end(PAGINA);
}).listen(porta, '127.0.0.1', () => console.log('pronto'));
