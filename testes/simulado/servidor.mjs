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
// Não toca: serve para conferir os botões e se o arquivo baixado é o original.
const FILME = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('mp42'), Buffer.alloc(300000, 'quadro')]);

const VIDEO = {
  id: 'filme', name: 'ondas', sourceUrl: process.env.MP_FILME || 'https://gcdn.picsart.com/orig/filme.mp4', sizeInBytes: FILME.length, preview: { url: 'https://gcdn.picsart.com/previa/filme?r=480', width: 720, height: 480 },
  attributes: [{ property: 'model', value: 'seedance-2.5' }, { property: 'aiSDKPayload', value: JSON.stringify({ prompt: 'Ondas ao pôr do sol', resolution: '1080p', aspectRatio: '16:9', duration: 10, generateAudio: true, draft: false, imageUrls: { first: 'https://cdn.picsart.com/x' } }) }],
};
const arquivos = () => [...Object.entries(IMAGENS).map(([id, [f]]) => ({
  id, name: id === 'grande' ? '../bancada ação' : id, sourceUrl: `https://gcdn.picsart.com/orig/${id}`,
  sizeInBytes: ler(f).length + (id === 'cortado' ? 7 : 0),
  preview: { url: `https://gcdn.picsart.com/previa/${id}?type=webp&to=min&r=480`, width: 720, height: 480 },
  // A ficha da geração, no formato do site. Só uma foto tem, para testar as duas situações.
  attributes: id === 'grande' ? [{ property: 'model', value: 'gemini-nano-banana-3' }, { property: 'aiSDKPayload', value: JSON.stringify({ prompt: 'Uma xícara de café\nluz da manhã', resolution: '8K', aspectRatio: '3:4', draftTask: 'codigo-interno', imageUrls: ['https://cdn.picsart.com/x'] }) }] : [],
})), VIDEO];

// Campo de geração como o do site: o estado só existe no React, a lista curta não tem todos os modelos,
// cada modelo tem as suas opções e tudo volta ao padrão do site a cada abertura.
const GERACAO = `
const T=i=>q('[data-testid="'+i+'"]');
const MODELOS={'gemini-nano-banana-3':['Nano Banana 3',{resolution:['1K','2K','4K','8K'],aspectRatio:['16:9','1:1','3:4','auto']},{thinkingLevel:['minimal','medium','high'],task:['auto','upscale'],background:['auto','opaque','transparent']}],
 'gemini-3.1-flash-image':['Nano Banana 2',{resolution:['1K','2K','4K'],aspectRatio:['16:9','1:1','auto']},{thinkingLevel:['minimal','high']}],
 'raro-v4':['Modelo Raro',{resolution:['1K','2K'],aspectRatio:['16:9','1:1']},{}],
 'seedance-2.5':['Seedance 2.5',{resolution:['480p','720p','1080p'],aspectRatio:['16:9','9:16','auto']},{colorDepth:['8','10']},{duration:15,generateAudio:true,draft:false,omniReferenceTaskType:'auto'}],
 'veo-3.1':['Veo 3.1',{duration:[4,6,8],resolution:['720p','1080p'],aspectRatio:['16:9','9:16']},{},{generateAudio:true}]};
// O 4º item é só dos modelos de vídeo: duração pelo campo, e as chaves de áudio e rascunho, que ficam fora da janela de opções.
const doVideo=m=>!!MODELOS[m][3];
let modo='video',modelo='seedance-2.5',ultimo={image:'gemini-3.1-flash-image',video:modelo},ctx={prompt:'',count:1},quantos=1,janela='',avancado=false;
const barra=T('prompt-bar-v2');
const raiz={stateNode:{}};const velha={stateNode:barra,return:raiz,memoizedProps:{children:[{props:{context:{prompt:'VELHO',count:9}}}]}};const fibra={stateNode:barra,return:raiz};
raiz.child=fibra;raiz.stateNode.current=raiz;barra.__reactFiber$teste=velha;
const trocar=m=>{modelo=m;ultimo[modo]=m;const d={...MODELOS[m][1],...MODELOS[m][2]};quantos=ctx.count??quantos;const n={prompt:ctx.prompt,...(doVideo(m)?{}:{count:quantos})};for(const k in d)n[k]=d[k].includes(ctx[k])?ctx[k]:d[k][0];ctx={...n,...MODELOS[m][3]}};
let antesDoRascunho='';
const chave=(id,k,f)=>{const b=T(id);b.hidden=!(k in ctx);b.setAttribute('aria-checked',!!ctx[k]);b.onclick=()=>setTimeout(()=>{ctx={...ctx,[k]:!ctx[k]};f?.();desenha()},20)};
const desenha=()=>{fibra.memoizedProps={children:[null,[{props:{children:{props:{context:ctx}}}}]]};
 history.replaceState(0,'','?model='+modelo+'&mode='+modo);
 chave('spec-audio','generateAudio');chave('spec-draft','draft',()=>{if(ctx.draft){antesDoRascunho=ctx.resolution;ctx.resolution='480p'}else ctx.resolution=antesDoRascunho||ctx.resolution});
 for(const m of ['video','image'])T('mode-tab-'+m).setAttribute('aria-selected',modo==m);
 T('model-selector').textContent=MODELOS[modelo]?.[0]||modelo;T('spec-params').textContent=ctx.resolution+' '+ctx.aspectRatio;T('count-value').textContent=ctx.count??'';for(const i of ['count-value','count-increment','count-decrement'])T(i).hidden=!('count' in ctx);
 const J=q('#janela');J.replaceChildren();
 if(janela=='opcoes'){J.innerHTML='<div id=pop data-testid=settings-popover></div>';const p=J.firstChild;
  const grupo=(pre,o)=>{for(const k in o)for(const v of o[k]){const b=document.createElement('button');b.dataset.testid=pre+'-option-'+k+'-'+v;b.setAttribute('aria-pressed',ctx[k]==v);b.textContent=v;b.onclick=()=>setTimeout(()=>{ctx={...ctx,[k]:v};desenha()},20);p.append(b)}};
  grupo('settings',MODELOS[modelo][1]);
  if(MODELOS[modelo][3]?.duration){const i=document.createElement('input');i.dataset.testid='duration-input';i.value=ctx.duration;i.oninput=()=>{ctx={...ctx,duration:Number(i.value)};desenha()};p.append(i)}
  const a=document.createElement('button');a.dataset.testid='settings-advanced-toggle';a.setAttribute('aria-expanded',avancado);a.textContent='Advanced';a.onclick=()=>{avancado=!avancado;desenha()};p.append(a);if(avancado)grupo('advanced',MODELOS[modelo][2])}
 if(janela=='modelos'){J.innerHTML='<div id=modelos data-testid=model-dropdown><input data-testid=model-dropdown-search><div></div></div>';const l=J.querySelector('#modelos>div'),i=J.querySelector('input');
  const lista=()=>{l.replaceChildren();for(const m in MODELOS){if(doVideo(m)!=(modo=='video'))continue;if(i.value?!MODELOS[m][0].toLowerCase().includes(i.value.toLowerCase()):m=='raro-v4')continue;const d=document.createElement('div');d.id='model-dropdown-row-'+m;d.innerHTML='<button data-testid=model-card></button>';d.firstChild.textContent=MODELOS[m][0];d.firstChild.onclick=()=>{janela='';setTimeout(()=>{trocar(m);desenha()},60)};l.append(d)}};i.oninput=lista;lista()}
};
trocar(modelo);desenha();
for(const m of ['video','image'])T('mode-tab-'+m).onclick=()=>{modo=m;janela='';trocar(ultimo[m]);desenha()};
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

// Espaços de referência e a janela de escolha, como no site: a imagem pede "Add", o vídeo fecha a janela sozinho.
const REFERENCIAS = `
window.recebidas=[];window.recusar=false;window.semEspacos=false;window.demora=400;
const ESPACOS=()=>semEspacos?[]:modo=='video'?[['frame:first','image','Start'],['frame:last','image','End'],['ref:imageUrls:0','image','IMAGE'],['ref:videoUrls:0','video','VIDEO'],['ref:audioUrls:0','audio','AUDIO']]:[['ref:imageUrls:0','image','IMAGE']];
const cheios={};
const pintaEspacos=()=>{const L=q('#espacos');L.replaceChildren();for(const [id,tipo,nome] of ESPACOS()){const b=document.createElement('button');b.dataset.slotId=id;b.dataset.kind=tipo;b.textContent=nome;b.style.minHeight='40px';
 b.disabled=id=='frame:last'&&!cheios['frame:first']||id.startsWith('frame:')&&Object.keys(cheios).some(k=>k.startsWith('ref:'));b.__reactFiber$teste={return:{memoizedProps:{config:{max:10,maxDurationSec:tipo=='video'?12.2:undefined}}}};
 b.onclick=()=>escolherArquivo(id,tipo);L.append(b);if(cheios[id]){const x=document.createElement('button');x.dataset.testid='thumbnail-remove';x.textContent='x';x.onclick=()=>{delete cheios[id];pintaEspacos()};L.append(x)}}};
const escolherArquivo=(id,tipo)=>{const d=document.createElement('div');d.setAttribute('role','dialog');d.style.cssText='position:fixed;inset:0;z-index:99;background:#000c';
 d.innerHTML='<div data-testid=media-picker style="position:absolute;inset:80px 12px;background:#222"><input type=file data-testid=media-picker-file-input><span id=quantos>0/30 selected</span><button data-testid=media-picker-close>x</button><button data-testid=media-picker-confirm disabled>Add</button></div>';
 document.body.append(d);T('media-picker-close').onclick=()=>d.remove();if(tipo=='video')T('media-picker-confirm').remove();
 T('media-picker-file-input').onchange=async e=>{const f=e.target.files[0];const b=new Uint8Array(await f.arrayBuffer());const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
  let w=0,a=0;if(f.type.startsWith('image/')){const m=await createImageBitmap(f);w=m.width;a=m.height}
  setTimeout(()=>{if(recusar||!d.isConnected)return;recebidas.push({id,nome:f.name,tipo:f.type,bytes:f.size,w,a,h,exif:new TextDecoder('latin1').decode(b.slice(0,4000)).includes('Exif')});
   const por=()=>{cheios[id]=1;d.remove();pintaEspacos()};if(tipo=='video')por();else{q('#quantos').textContent='1/30 selected';T('media-picker-confirm').disabled=false;T('media-picker-confirm').onclick=por}},demora)}};
pintaEspacos();for(const m of ['video','image'])T('mode-tab-'+m).addEventListener('click',()=>setTimeout(pintaEspacos,30));
`;

// As duas versões do painel da foto do site. Na "rail", o painel corta o que passa da borda, como no real.
const MODAL = `
const I={video:'M4 6h8v8H4zM12 9l4-2v6l-4-2',recriar:'M15 7a6 6 0 1 0 1 5M15 3v4h-4',usar:'M4 4h12v12H4zM4 13l4-4 8 6',ferramentas:'M4 4h7M4 4v12h12V9M9 11l7-7',baixar:'M10 3v9M6.5 8.7 10 12l3.500-3.500M4 16h12'};
const ic=n=>'<svg width=20 height=20 viewBox="0 0 20 20" fill=none stroke=currentColor stroke-width=1.500><path d="'+I[n]+'"/></svg>';
window.versao='rail';window.baixouSite=0;window.pop=null;
window.animou=0;const TEXTOS='<div data-testid=heading-wrapper><h2 data-testid=file-name style="margin:0">bancada-de-marmore-com-xicara</h2><p>25 Dec 2026</p><span data-testid=panel-model-row>Nano Banana 3</span></div>',PROMPT='<section><header class=lin><h3>Prompt</h3><button data-testid=prompt-copy>c</button></header><p>Uma xicara de cafe sobre uma bancada de marmore branco, luz da manha</p></section><ul style="margin:0"><li>8K</li><li>JPEG</li><li>9984 x 6656</li></ul>';
const menuDe=(id,itens,estilo,onde)=>{const a=T(id);if(a){a.remove();return}const p=document.createElement('div');p.className='pop';p.dataset.testid=id;p.style.cssText=estilo;for(const x of itens){const b=document.createElement('button');b.textContent=x;if(id=='generation-use-menu-popover')b.dataset.testid='generation-action-'+x.toLowerCase().replace(/ /g,'-');b.style.cssText='display:block;width:100%;height:36px;padding:0 12px;border-radius:10px;background:none;text-align:left';b.onclick=()=>{baixouSite++;p.remove()};p.append(b)}onde.append(p)};
window.atrasoFoto=0;
const q2=(F)=>{const r=F.querySelector('[data-testid=file-preview-root]');r.querySelector('[data-testid=heading-wrapper]').remove();return r.innerHTML};
// A outra tela de foto do site no celular: uma folha com os três pontos no alto, sem seta de formatos e sem botão de fechar.
const PONTOS='<div data-testid=three-dot-dropdown-container style="position:relative"><button data-testid=three-dot-button>...</button></div>';
const naFolha=(F,dentro)=>{F.innerHTML='<div data-testid=item-preview-sheet role=dialog style="position:fixed;inset:32px 0 0;background:#181818"><div data-testid=overlay style="position:absolute;left:0;right:0;top:-32px;height:44px"></div><div style="position:absolute;inset:12px 0 0;overflow-y:auto"><div data-testid=file-preview-root style="position:relative;inset:auto;display:flex;flex-direction:column;gap:12px;padding:0 12px 24px">'+dentro+'</div></div></div>';
 document.body.append(F);T('overlay').onclick=()=>F.remove();T('three-dot-button').onclick=()=>{const p=T('dropdown-container');if(p){p.remove();return}const d=document.createElement('div');d.dataset.testid='dropdown-container';d.style.cssText='position:absolute;right:0;top:36px;background:#333';d.innerHTML='<button data-testid=dropdown-item>Rename</button>';T('three-dot-dropdown-container').append(d)}};
// Vídeo aberto, como no real: sem foto no lugar da foto, sem Copiar e com o prompt fora de uma seção.
window.abrirVideo=()=>{q('#fundo')?.remove();const F=document.createElement('div');F.id='fundo';F.dataset.v='current';
 F.innerHTML='<div data-testid=file-preview-root><div data-testid=image-holder><video id=aberto src="https://gcdn.picsart.com/orig/filme.mp4" poster="https://gcdn.picsart.com/previa/filme?r=1440" style="width:100%;height:100%"></video></div><div data-testid=content-wrapper><div data-testid=heading-wrapper><h2 data-testid=file-name style="margin:0">ondas</h2></div><div class=col style="gap:16px;min-height:0"><div class=col style="flex:1;overflow:auto"><div><div class=lin><h3>Prompt</h3><button data-testid=prompt-copy>c</button></div><p>Ondas ao por do sol</p></div></div><div class=col style="margin-top:auto"><button data-testid=generation-action-extend style="background:#e55cf5;color:#000">'+ic('video')+'Extend</button><button data-testid=generation-action-recreate>'+ic('recriar')+'Recreate</button><div class=lin><button data-testid=generation-use-menu>'+ic('usar')+'Use video</button><button data-testid=generation-download>'+ic('baixar')+'Download</button></div></div></div></div></div>';
 if(versao=='folha')naFolha(F,'<div data-testid=heading-wrapper class=lin><h2 data-testid=file-name style="flex:1;margin:0">ondas</h2>'+PONTOS+'</div>'+q2(F));
 document.body.append(F);T('generation-download').onclick=()=>{baixouSite++}};
window.abrirFoto=(u)=>{q('#fundo')?.remove();const F=document.createElement('div');F.id='fundo';F.dataset.v=versao;
 if(atrasoFoto){const ms=atrasoFoto;atrasoFoto=0;F.innerHTML='<div data-testid=file-preview-root data-panel-preview></div>';document.body.append(F);setTimeout(()=>abrirFoto(u),ms);return}
 const foto='<img id=aberta draggable=false'+(versao=='folha'?' style="width:100%"':'')+'>',acoes='<button data-testid=generation-action-video style="background:#e55cf5;color:#000">'+ic('video')+'Animate</button><button data-testid=generation-action-recreate>'+ic('recriar')+'Recreate</button>';
 if(versao=='folha'){naFolha(F,'<div data-testid=heading-wrapper class=lin><h2 data-testid=file-name style="flex:1;margin:0">bancada</h2>'+PONTOS+'</div><div data-testid=image-holder>'+foto+'</div><div data-testid=content-wrapper style="width:auto"><div class=col style="gap:16px"><div class=col>'+PROMPT+'</div><div class=col style="gap:8px"><div class=lin>'+acoes+'</div><div class=lin><button data-testid=generation-use-menu style="flex:1">'+ic('usar')+'Use photo</button><span style="display:flex"><button data-testid=generation-download>'+ic('baixar')+'</button></span></div></div></div></div>');
  T('generation-download').onclick=()=>{baixouSite++};for(const i of F.querySelectorAll('img'))i.src=u;return}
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
<div id=espacos></div><div><button data-testid=mode-tab-video role=tab aria-selected=true>Video</button><button data-testid=mode-tab-image role=tab aria-selected=false>Image</button>
<button data-testid=model-selector></button><button data-testid=spec-params></button><button data-testid=spec-audio role=switch>Audio</button><button data-testid=spec-draft role=switch>Draft</button><button data-testid=count-decrement>-</button><span data-testid=count-value></span><button data-testid=count-increment>+</button>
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
${REFERENCIAS}
${MODAL}
fetch('https://api.picsart.com/gw-v2/cloud-storage/v1/me/files').then(r=>r.json()).then(j=>{
 for(const f of [...j.response,{id:'desconhecida',preview:{url:'https://gcdn.picsart.com/previa/desconhecida?r=480'}}]){
  const i=new Image(120,80);i.src=f.preview.url;i.id='g-'+f.id;i.style.display='block';
  // Como na grade real: cada foto numa moldura posicionada, do tamanho dela.
  const m=document.createElement('div');m.className='relative';m.style.cssText='position:relative;display:inline-block;vertical-align:bottom;margin-right:4px';m.append(i);q('#grade').append(m);
  if(f.id==='grande'){const p=new Image(24,24);p.src=f.preview.url;p.id='pasta';const n=m.cloneNode();n.append(p);menu.append(n)}
  i.onclick=()=>f.id==='filme'?abrirVideo():abrirFoto(f.preview.url.replace('r=480','r=1440'));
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
  if (host === 'gcdn.picsart.com' && p[1] === 'filme.mp4') { if (req.headers['sec-fetch-dest'] !== 'video') console.log('orig filme'); res.writeHead(200, { ...cors, 'content-type': 'video/mp4' }); return res.end(FILME); }
  if (host === 'gcdn.picsart.com' && p[0] === 'orig') { const [f, t] = IMAGENS[p[1]]; console.log('orig', p[1]); return setTimeout(() => { res.writeHead(200, { ...cors, 'content-type': t }); res.end(ler(f)); }, ATRASO); }
  if (host === 'gcdn.picsart.com') { res.writeHead(200, { ...cors, 'content-type': 'image/png' }); return res.end(ler('previa.png')); }
  // Política parecida com a de um site real: bloqueia estilo e conexão de fora.
  res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'; script-src 'nonce-x'; style-src 'self' 'unsafe-inline'; img-src https://*.picsart.com; media-src https://*.picsart.com; connect-src https://*.picsart.com" });
  setTimeout(() => res.end(PAGINA), ATRASO);
}).listen(porta, '127.0.0.1', () => console.log('pronto'));
