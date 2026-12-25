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

const PAGINA = `<!doctype html><meta charset=utf-8><title>simulado</title>
<style>body{background:#121212;color:#fff;font:14px sans-serif;margin:0;display:flex;gap:16px}img{display:block}.painel{width:260px}.l{display:flex}</style>
<nav><button data-testid="boards-sidebar-profile-button"><span data-testid="avatar-image"></span><span id=quem></span></button>
<p><input id=u placeholder=nome><button id=entrar>Entrar</button>
<p id=grade></p><a id=fora href="https://accounts.google.com/o/oauth2/auth">Google</a></nav>
<div id=visor></div>
<script nonce=x>
const q=s=>document.querySelector(s);
const c=()=>document.cookie.match(/u=([^;]+)/)?.[1];
const pinta=()=>{q('#quem').textContent=c()?'@'+c():''};pinta();
q('#entrar').onclick=()=>{document.cookie='u='+q('#u').value+';max-age=9999999;path=/;secure';pinta()};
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
