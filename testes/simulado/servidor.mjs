// Site simulado com os identificadores do PicsArt, para testar sem gastar créditos nem tocar no site real.
// Uso: node servidor.mjs <pasta-com-cert-e-imagens> <porta>
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';

const [pasta, porta] = [process.argv[2], Number(process.argv[3] || 8443)];
// Atraso, em ms, da página e dos originais: serve para ver as telas de carregamento.
const ATRASO = Number(process.env.MP_ATRASO || 0);
const ler = (n) => fs.readFileSync(path.join(pasta, n));
const IMAGENS = { pequena: ['previa.png', 'image/png'], grande: ['grande.jpg', 'image/jpeg'], alfa: ['alfa.png', 'image/png'], falso: ['falso.jpg', 'image/jpeg'], cortado: ['grande.jpg', 'image/jpeg'] };

const arquivos = () => Object.entries(IMAGENS).map(([id, [f]]) => ({
  id, name: id === 'grande' ? '../bancada ação' : id, sourceUrl: `https://gcdn.picsart.com/orig/${id}`,
  sizeInBytes: ler(f).length + (id === 'cortado' ? 7 : 0),
  preview: { url: `https://gcdn.picsart.com/previa/${id}?type=webp&to=min&r=480`, width: 720, height: 480 },
  // A ficha da geração, no formato do site. Só uma foto tem, para testar as duas situações.
  attributes: id === 'grande' ? [{ property: 'model', value: 'gemini-nano-banana-3' }, { property: 'aiSDKPayload', value: JSON.stringify({ prompt: 'Uma xícara de café\nluz da manhã', resolution: '8K', aspectRatio: '3:4', draftTask: 'codigo-interno', imageUrls: ['https://cdn.picsart.com/x'] }) }] : [],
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
const E=T('prompt-editor');
// O editor real (Lexical) ignora o comando antigo de apagar e atende ao aviso.
const comando=document.execCommand.bind(document);document.execCommand=(n,...r)=>n==='delete'?false:comando(n,...r);
E.addEventListener('beforeinput',e=>{if(!e.isTrusted&&e.inputType==='deleteContentBackward'){e.preventDefault();getSelection().deleteFromDocument();leu()}});
const leu=()=>{ctx={...ctx,prompt:E.innerText};desenha()};E.oninput=leu;
window.coladas=[];E.onpaste=e=>{e.preventDefault();const F=[...e.clipboardData.items].map(i=>i.getAsFile()).filter(Boolean);
 if(F.length){for(const f of F)createImageBitmap(f).then(b=>{const k=document.createElement('canvas');k.width=b.width;k.height=b.height;const x=k.getContext('2d');x.drawImage(b,0,0);coladas.push({nome:f.name,tipo:f.type,bytes:f.size,w:b.width,h:b.height,canto:[...x.getImageData(2,2,1,1).data],meio:[...x.getImageData(b.width>>1,b.height>>1,1,1).data]});k.style.cssText='height:64px;display:block';E.before(k)});return}
 document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));leu()};
window.gerados=[];T('generate-button').onclick=e=>{gerados.push(e.isTrusted)};
`;

// As duas versões do painel da foto do site. Na "rail", o painel corta o que passa da borda, como no real.
const MODAL = `
const I={video:'M4 6h8v8H4zM12 9l4-2v6l-4-2',recriar:'M15 7a6 6 0 1 0 1 5M15 3v4h-4',usar:'M4 4h12v12H4zM4 13l4-4 8 6',ferramentas:'M4 4h7M4 4v12h12V9M9 11l7-7',baixar:'M10 3v9M6.5 8.7 10 12l3.500-3.500M4 16h12'};
const ic=n=>'<svg width=20 height=20 viewBox="0 0 20 20" fill=none stroke=currentColor stroke-width=1.500><path d="'+I[n]+'"/></svg>';
window.versao='rail';window.baixouSite=0;window.pop=null;
window.animou=0;const TEXTOS='<div data-testid=heading-wrapper><h2 data-testid=file-name style="margin:0">bancada-de-marmore-com-xicara</h2><p>25 Dec 2026</p><span data-testid=panel-model-row>Nano Banana 3</span></div>',PROMPT='<section><header class=lin><h3>Prompt</h3><button data-testid=prompt-copy>c</button></header><p>Uma xicara de cafe sobre uma bancada de marmore branco, luz da manha</p></section><ul style="margin:0"><li>8K</li><li>JPEG</li><li>9984 x 6656</li></ul>';
const menuDe=(id,itens,estilo,onde)=>{const a=T(id);if(a){a.remove();return}const p=document.createElement('div');p.className='pop';p.dataset.testid=id;p.style.cssText=estilo;for(const x of itens){const b=document.createElement('button');b.textContent=x;if(id=='generation-use-menu-popover')b.dataset.testid='generation-action-'+x.toLowerCase().replace(/ /g,'-');b.style.cssText='display:block;width:100%;height:36px;padding:0 12px;border-radius:10px;background:none;text-align:left';b.onclick=()=>{baixouSite++;p.remove()};p.append(b)}onde.append(p)};
window.atrasoFoto=0;
window.abrirFoto=(u)=>{q('#fundo')?.remove();const F=document.createElement('div');F.id='fundo';F.dataset.v=versao;
 if(atrasoFoto){const ms=atrasoFoto;atrasoFoto=0;F.innerHTML='<div data-testid=file-preview-root data-panel-preview></div>';document.body.append(F);setTimeout(()=>abrirFoto(u),ms);return}
 const foto='<img id=aberta draggable=false>',acoes='<button data-testid=generation-action-video style="background:#e55cf5;color:#000">'+ic('video')+'Animate</button><button data-testid=generation-action-recreate>'+ic('recriar')+'Recreate</button>';
 F.innerHTML=versao=='rail'
 ?'<div data-testid=file-preview-root data-panel-preview><div style="position:absolute;inset:0"><img class=desfoque style="position:absolute;inset:0;width:100%;height:100%;opacity:.2"><div data-testid=image-holder style="position:absolute;left:16px;right:400px;top:16px;display:flex;align-items:center;justify-content:center">'+foto+'</div></div><aside data-testid=content-wrapper><div class=lin style="flex:none"><div class=lin id=dl style="gap:0"><button data-testid=generation-download style="width:130px">'+ic('baixar')+'Download</button><div style="position:relative" id=dlm><button data-testid=generation-download-options style="width:40px">v</button></div></div><span style="flex:1"></span><button data-testid=panel-close>x</button></div><div style="flex:1;min-height:0;overflow-y:auto"><div class=col style="gap:20px">'+TEXTOS+PROMPT+'</div></div><div class=col style="flex:none">'+acoes+'<div class=lin data-testid=action-footer-row><div style="position:relative;flex:1" id=um><button data-testid=generation-use-menu style="width:100%">'+ic('usar')+'Use photo</button></div><div style="flex:auto"><button data-testid=edit-media-button style="width:100%">'+ic('ferramentas')+'Tools</button></div></div></div><div data-testid=generation-reactions style="flex:none;height:45px">How do you like the result?</div></aside></div>'
 :'<div data-testid=file-preview-root><div data-testid=image-holder>'+foto+'</div><div data-testid=content-wrapper>'+TEXTOS+'<div class=col style="gap:16px;min-height:0"><div class=col style="flex:1;overflow:auto">'+PROMPT+'</div><div class=col style="margin-top:auto"><div class=col id=bb><div style="display:contents">'+acoes+'</div><div class=lin><button data-testid=generation-use-menu>'+ic('usar')+'Use photo</button><span style="display:inline-flex"><button data-testid=generation-download>'+ic('baixar')+'Download</button></span></div></div></div></div></div></div>';
 document.body.append(F);for(const i of F.querySelectorAll('img'))i.src=u;
 if(versao=='rail'){q('[data-testid=image-holder]').style.bottom='';T('generation-download').onclick=()=>{baixouSite++};T('generation-download-options').onclick=()=>menuDe('generation-download-popover',['PNG','JPEG','WebP','PDF','Low','Medium','High'],'right:0;top:43px',q('#dlm'));
  T('generation-use-menu').onclick=()=>menuDe('generation-use-menu-popover',['Create ads','Edit','Use','Cutout','BG swap','Upscale','Music','Lipsync','Open in Editor'],'left:0;width:264px',q('#um'));T('generation-action-video').onclick=()=>{window.animou=(window.animou||0)+1};T('panel-close').onclick=()=>F.remove()}
 else T('generation-download').onclick=()=>menuDe('generation-download-popover',['PNG','JPEG','Download as JPEG'],'position:fixed;z-index:9;right:60px;top:260px;width:290px',document.body)};
`;

const PAGINA = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>simulado</title><script nonce=x>window.primeiraLingua=(document.cookie.split('; ').find((c)=>c.startsWith('language='))||'').slice(9)||navigator.language</script>
<style>body{background:#121212;color:#fff;font:14px sans-serif;margin:0;}#area{display:flex;gap:16px;width:100%}#principal{display:flex;gap:16px;position:relative}#ferramentas-area{position:absolute;top:220px;left:270px}#menu{position:fixed;left:0;top:0;bottom:0;width:150px;background:#1c1c1c}[data-testid=agent-panel]{width:260px;margin-left:auto;background:#222}img{display:block}.painel{width:260px}#barra{border:1px solid #444;padding:12px;width:600px}@media(min-width:2000px){[data-testid=prompt-panel-shell]{width:calc(100vw - 600px);max-width:960px}#principal #barra{width:auto}}#editor{max-height:160px;overflow:auto;min-height:40px;white-space:pre-wrap}#pop,#modelos{border:1px solid #555;padding:8px}#fundo{position:fixed;inset:0;background:#000a}:where(#fundo *){box-sizing:border-box}:where(#fundo) [data-testid=file-preview-root]{position:absolute;inset:36px;overflow:hidden;border-radius:20px;background:#181818}:where(#fundo[data-v=rail]) [data-testid=image-holder]{bottom:16px}:where(.pop[data-testid=generation-use-menu-popover]){bottom:calc(100% + 8px)}:where(#fundo) aside{position:absolute;top:12px;right:12px;bottom:12px;width:372px;display:flex;flex-direction:column;gap:20px;overflow-y:auto;background:#1c1c1c;border-radius:18px;padding:12px 20px 20px 24px}:where(#fundo) .col{display:flex;flex-direction:column;gap:8px}#fundo .lin{display:flex;align-items:center;gap:8px}#fundo [data-testid=image-holder] img{max-width:100%;max-height:100%}:where(#fundo) button{display:flex;align-items:center;justify-content:center;gap:8px;padding:0 14px;font-weight:600;height:40px;border-radius:20px;border:0;background:#333;color:#fff}.pop{position:absolute;z-index:30;width:220px;background:#1c1c1c;border:1px solid #555;border-radius:16px;padding:4px;overflow-y:auto}:where(#fundo[data-v=current]) [data-testid=file-preview-root]{overflow:visible;display:flex;gap:12px;padding:0 16px}#fundo[data-v=current] [data-testid=image-holder]{position:relative;flex:1;padding:12px 0;min-width:0}:where(#fundo[data-v=current]) [data-testid=content-wrapper]{width:344px;display:grid;grid-template-rows:auto 1fr;gap:16px;padding-left:12px;min-height:0}.l{display:flex}</style>
<div data-testid=workspace-content id=area><div id=menu><button data-testid="boards-sidebar-profile-button"><span data-testid="avatar-image"></span><span id=quem></span></button><button data-testid=boards-sidebar-hide-button>Hide</button></div><div aria-hidden=true style="width:150px;flex:none"></div>
<div id=principal><div id=ferramentas-area><button id=abre-agente data-agent-button aria-pressed=true>Agent</button></div><nav>
<p><input id=u placeholder=nome><button id=entrar>Entrar</button>
<p id=grade></p><a id=fora href="https://accounts.google.com/o/oauth2/auth">Google</a></nav>
<div><div data-testid=prompt-panel-shell><div data-testid=prompt-bar-v2 id=barra>
<div data-testid=prompt-editor id=editor class="max-h-[160px]" contenteditable=plaintext-only role=textbox></div>
<div><button data-testid=mode-tab-video role=tab aria-selected=true>Video</button><button data-testid=mode-tab-image role=tab aria-selected=false>Image</button>
<button data-testid=model-selector></button><button data-testid=spec-params></button><button data-testid=count-decrement>-</button><span data-testid=count-value></span><button data-testid=count-increment>+</button>
<button data-testid=generate-button>Generate</button></div></div></div><div id=janela></div><div id=visor></div></div></div></div><div id=pnWrapper><div id=pnCard style="position:fixed;z-index:999999;left:0;top:0;width:300px;height:150px;background:#000">Turn On Notifications</div></div><div data-testid=special-offer-popup style="position:fixed;inset:0;z-index:1001;background:#000c">Oferta</div><div data-testid=banner-content id=anuncio><button data-testid=promo-top-banner-button>Claim offer</button></div>
<script nonce=x>
const q=s=>document.querySelector(s);
const c=()=>document.cookie.match(/u=([^;]+)/)?.[1];
const pinta=()=>{q('#quem').textContent=c()?'@'+c():''};pinta();
q('#entrar').onclick=()=>{document.cookie='u='+q('#u').value+';max-age=9999999;path=/;secure';pinta()};
const menu=q('#menu'),vao=menu.nextElementSibling;
const alternaMenu=()=>{const aberto=menu.isConnected;if(aberto){menu.remove();vao.remove();const b=document.createElement('button');b.dataset.testid='boards-sidebar-show-button';b.textContent='Show';b.onclick=alternaMenu;q('#ferramentas-area').prepend(b)}else{T('boards-sidebar-show-button').remove();q('#area').prepend(menu,vao)}};
q('[data-testid=boards-sidebar-hide-button]').onclick=alternaMenu;
document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key=='b')alternaMenu()});
const agente=()=>{const a=q('[data-testid=agent-panel]');if(a)a.remove();else{const n=document.createElement('aside');n.dataset.testid='agent-panel';n.textContent='Agent';q('#area').append(n)};q('#abre-agente').ariaPressed=String(!a)};q('#abre-agente').onclick=agente;agente();
// O site pergunta o saldo ao abrir e depois de cada geração.
window.pedirSaldo=()=>fetch('https://api.picsart.com/gw-v2/guard/credits?u='+(c()||''));pedirSaldo();q('#entrar').addEventListener('click',()=>setTimeout(pedirSaldo,50));
${GERACAO}
${MODAL}
fetch('https://api.picsart.com/gw-v2/cloud-storage/v1/me/files').then(r=>r.json()).then(j=>{
 for(const f of [...j.response,{id:'desconhecida',preview:{url:'https://gcdn.picsart.com/previa/desconhecida?r=480'}}]){
  const i=new Image(120,80);i.src=f.preview.url;i.id='g-'+f.id;i.style.display='block';
  // Como na grade real: cada foto numa moldura posicionada, do tamanho dela.
  const m=document.createElement('div');m.className='relative';m.style.cssText='position:relative;display:inline-block;vertical-align:bottom;margin-right:4px';m.append(i);q('#grade').append(m);
  if(f.id==='grande'){const p=new Image(24,24);p.src=f.preview.url;p.id='pasta';const n=m.cloneNode();n.append(p);menu.append(n)}
  i.onclick=()=>abrirFoto(f.preview.url.replace('r=480','r=1440'));
 }});
</script>`;

https.createServer({ key: ler('chave.pem'), cert: ler('cert.pem') }, (req, res) => {
  const host = req.headers.host.split(':')[0];
  const cors = { 'access-control-allow-origin': '*' };
  const p = req.url.split('?')[0].split('/').filter(Boolean);
  if (req.headers.cookie && p[0] === 'orig') console.log('COOKIE ENVIADO AO BUSCAR ORIGINAL');
  if (host === 'api.picsart.com' && req.url.includes('/guard/credits')) {
    const u = new URL(req.url, 'https://x').searchParams.get('u');
    const response = u === 'conta_um' ? { credits: 1234.6, addonCredits: 5, tierCredits: 2000, renewDate: '2099-01-12T00:00:00.000Z', period: 'month' } : u ? { credits: 40, addonCredits: 0, tierCredits: 40, renewDate: null, period: null } : null;
    res.writeHead(200, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify({ status: 'success', response }));
  }
  if (host === 'api.picsart.com') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify({ response: arquivos() })); }
  if (host === 'gcdn.picsart.com' && p[0] === 'orig') { const [f, t] = IMAGENS[p[1]]; console.log('orig', p[1]); return setTimeout(() => { res.writeHead(200, { ...cors, 'content-type': t }); res.end(ler(f)); }, ATRASO); }
  if (host === 'gcdn.picsart.com') { res.writeHead(200, { ...cors, 'content-type': 'image/png' }); return res.end(ler('previa.png')); }
  // Política parecida com a de um site real: bloqueia estilo e conexão de fora.
  res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'; script-src 'nonce-x'; style-src 'self' 'unsafe-inline'; img-src https://*.picsart.com; connect-src https://*.picsart.com" });
  setTimeout(() => res.end(PAGINA), ATRASO);
}).listen(porta, '127.0.0.1', () => console.log('pronto'));
