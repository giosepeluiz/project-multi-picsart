// Painel da foto: as duas versões do site, em vários tamanhos. Uso: node modal.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir } from './cdp.mjs';
import { abrir, barra, confere, emPortugues, falhou, fechar, salvar, telaNova, terminar } from './preparar.mjs';

let t;
const caixa = (sel) => t.js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,d:r.right,b:r.bottom,l:r.width,a:r.height}})()`);
const T = (id) => `[data-testid=${id}]`;
// Inteiro: cada canto do menu é mesmo o menu, sem corte nem algo por cima.
const inteiro = (id) => t.js(`(()=>{const p=document.querySelector('${T(id)}');const r=p.getBoundingClientRect();return [[r.x+12,r.y+12],[r.right-12,r.y+12],[r.x+12,r.bottom-12],[r.right-12,r.bottom-12]].every(([x,y])=>p.contains(document.elementFromPoint(x,y)))})()`);

try {
  await abrir();
  await emPortugues();
  await barra.js('__TAURI_INTERNALS__.invoke("navegar",{acao:"recarregar"})');
  t = await telaNova(async (x) => { await ate(async () => (await x.sombra()).some((y) => y.tag === 'P' && y.texto), 'frase do carregamento', 8000); await salvar(x, 'm-carregando'); });
  await dormir(800);
  confere('publicidade escondida desde o começo', await t.js('["#anuncio","#pnCard","[data-testid=special-offer-popup]"].every(s=>!document.querySelector(s).getClientRects().length)'));
  for (const versao of ['rail', 'current']) {
    for (const [l, a] of [[1280, 760], [1626, 1296], [1920, 960], [920, 760], [800, 500], [1366, 640]]) {
      const n = `${versao} ${l}x${a}: `;
      await t.manda('Emulation.setDeviceMetricsOverride', { width: l, height: a, deviceScaleFactor: 1, mobile: false });
      await t.js(`versao='${versao}';abrirFoto(document.querySelector('#g-grande').src.replace('r=480','r=1440'))`);
      await ate(async () => (await t.sombra()).filter((x) => x.tag === 'BUTTON' && x.texto === 'Copiar original').length === 1, n + 'copiar');
      await dormir(350);
      const [foto, titulo, copy] = [await caixa(T('image-holder')), await caixa(T('heading-wrapper')), await t.js(`(()=>{const c=document.querySelector('${T('generation-action-recreate')}');let e=c;while(e&&!(getComputedStyle(e).display==='flex'&&getComputedStyle(e).flexDirection==='column'))e=e.parentElement;const h=e.firstElementChild.getBoundingClientRect(),r=c.getBoundingClientRect();return {junto:r.y-h.bottom<=12&&r.y>h.y,l:h.width,x:h.x===r.x}})()`)];
      confere(n + 'Copiar logo acima dos botões do site', copy.junto && copy.x && copy.l > 200, JSON.stringify(copy));
      if (a < 860) confere(n + 'textos embaixo da foto', titulo.y >= foto.b - 1 && titulo.b <= a, JSON.stringify([foto, titulo]));
      else confere(n + 'textos ficam na coluna', titulo.x > foto.d - 1);
      if (versao === 'rail' && a < 860) { const p = await caixa('[data-testid=file-preview-root] aside'); confere(n + 'botões não cobrem a faixa', p.b <= titulo.y, JSON.stringify([p.b, titulo.y])); }
      await t.clicar(T(versao === 'rail' ? 'generation-download-options' : 'generation-download'));
      await ate(async () => (await t.sombra()).some((x) => x.texto.startsWith('Original')), n + 'original no menu');
      if (versao === 'rail') {
        confere(n + 'um menu de formatos só', await t.js(`[...document.querySelectorAll('${T('generation-download-popover')} button')].every(b=>!b.getClientRects().length)`));
        confere(n + 'menu de download inteiro', await inteiro('generation-download-popover'), JSON.stringify(await caixa(T('generation-download-popover'))));
        await salvar(t, `m-${versao}-${l}x${a}`);
        await t.clicar(T('generation-download-options'));
        await t.clicar(T('generation-use-menu'));
        await ate(async () => (await t.sombra()).some((x) => x.tag === 'BUTTON' && x.texto === 'Animate'), n + 'Animate no menu');
        confere(n + 'Animate só no menu', (await caixa(T('generation-action-video'))).l === 0);
        confere(n + 'itens do Use photo sem fundo próprio', await t.js(`[...document.querySelectorAll('${T('generation-use-menu-popover')} button')].every((b)=>getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)')`));
        confere(n + 'Tools com ícone e nome', await t.js(`(()=>{const b=document.querySelector('${T('edit-media-button')}');return !!b.querySelector('svg')&&b.innerText.trim()==='Tools'&&b.offsetWidth>90})()`));
        confere(n + 'menu Use photo inteiro', await inteiro('generation-use-menu-popover'), JSON.stringify(await caixa(T('generation-use-menu-popover'))));
        await salvar(t, `m-usar-${l}x${a}`);
        const antes = await t.js('animou');
        await t.clicarSombra('Animate');
        confere(n + 'Animate aciona o do site uma vez', (await t.js('animou')) === antes + 1);
      } else { await salvar(t, `m-${versao}-${l}x${a}`); await t.clicar(T('generation-download')); }
    }
  }
  confere('sem erros de script', !t.erros.length, t.erros.join(' | '));
  await fechar();
} catch (e) { falhou(e.message); if (t) await salvar(t, 'falha').catch(() => {}); } finally { terminar(); }
