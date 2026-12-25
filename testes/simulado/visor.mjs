// Visor: original em 100% e comparação de duas fotos com o mesmo zoom.
// Uso: node visor.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir } from './cdp.mjs';
import { abrir, barra, confere, entrar, falhou, fechar, salvar, telaNova, terminar } from './preparar.mjs';

const menu = async (t, foto, item) => { await t.clicar(foto, 'right'); await t.clicarSombra(item); };
const aberto = () => ate(() => barra.js('!document.querySelector("#visor").hidden && document.querySelector("#carga-visor").hidden && !document.querySelector("#ver-real").disabled'), 'visor pronto', 60000);
const fechado = () => ate(() => barra.js('document.querySelector("#fundo").hidden'), 'visor fechado');
/** Cada foto: tamanho real, escala em pixels da tela, ponto dela que está no centro e o que sobra em volta. */
const fotos = () => barra.js(`[...document.querySelectorAll('.lado')].map(l=>{const i=l.firstChild,r=i.getBoundingClientRect(),c=l.getBoundingClientRect();return{w:i.naturalWidth,h:i.naturalHeight,escala:r.width/i.naturalWidth*devicePixelRatio,x:(c.x+c.width/2-r.x)/r.width,y:(c.y+c.height/2-r.y)/r.height,lx:c.x,ly:c.y,lw:c.width,lh:c.height,rw:r.width,rh:r.height,pontos:i.className,texto:l.nextSibling.innerText}})`);
const perto = (a, b, folga = .002) => Math.abs(a - b) <= folga;
const roda = (x, y, deltaY) => barra.manda('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });

try {
  await abrir();
  const t = await telaNova();
  await barra.js('__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"pt-BR"})');
  await entrar(t, 'conta_um');
  await ate(() => t.js('!!document.querySelector("#g-alfa")'), 'fotos');

  // Uma foto, aberta direto em 100%.
  await t.clicar('#g-grande', 'right');
  await salvar(t, 'v-menu');
  await t.clicarSombra('Ver em 100%');
  await aberto();
  let [f] = await fotos();
  confere('abre o original inteiro, não a prévia', f.w === 9984 && f.h === 6656, `${f.w} × ${f.h}`);
  confere('abre em 100%: um pixel da foto por pixel da tela', perto(f.escala, 1, .0001) && f.texto.includes('100%'), f.texto);
  await salvar(barra, 'v-cem');

  // O ponto sob o mouse não sai do lugar.
  const alvo = [f.lx + f.lw * .25, f.ly + f.lh * .3];
  const sob = (g) => [(alvo[0] - (g.lx + g.lw / 2)) / g.rw + g.x, (alvo[1] - (g.ly + g.lh / 2)) / g.rh + g.y];
  const antes = sob(f);
  await roda(...alvo, -300); await dormir(150);
  [f] = await fotos();
  const depois = sob(f);
  confere('a roda aproxima no ponto do mouse', f.escala > 1.5 && perto(antes[0], depois[0], .0005) && perto(antes[1], depois[1], .0005), `${Math.round(f.escala * 100)}%`);
  await barra.clicar('#ver-inteira'); [f] = await fotos();
  confere('Inteira mostra a foto toda', f.rw <= f.lw + 1 && f.rh <= f.lh + 1 && (perto(f.rw, f.lw, 1) || perto(f.rh, f.lh, 1)));
  for (let i = 0; i < 25; i++) await barra.tecla('-', 'Minus', 189);
  confere('não afasta além da foto inteira', perto((await fotos())[0].rw, f.rw, 1));
  for (let i = 0; i < 40; i++) await barra.tecla('+', 'Equal', 187);
  [f] = await fotos();
  confere('para em 800% e mostra os pixels sem borrar', perto(f.escala, 8, .01) && f.pontos === 'pontos', f.texto);
  // Arrastar além da borda não deixa vazio.
  await barra.tecla('1', 'Digit1', 49);
  const meio = [f.lx + f.lw / 2, f.ly + f.lh / 2];
  for (let i = 0; i < 14; i++) { await barra.mouse('mouseMoved', meio[0] - 300, meio[1] - 200, { button: 'none' }); await barra.mouse('mousePressed', meio[0] - 300, meio[1] - 200); await barra.mouse('mouseMoved', meio[0] + 300, meio[1] + 200, { buttons: 1 }); await barra.mouse('mouseReleased', meio[0] + 300, meio[1] + 200); }
  [f] = await fotos();
  confere('arrastar para na borda da foto', perto(f.x * f.rw, f.lw / 2, 1.5) && perto(f.y * f.rh, f.lh / 2, 1.5), `${f.x.toFixed(3)} ${f.y.toFixed(3)}`);
  await barra.tecla('Escape', 'Escape', 27);
  await fechado();
  confere('Esc fecha e solta as imagens', await barra.js('document.querySelector("#lados").childElementCount === 0'));

  // Fechar antes de a imagem chegar não deixa nada para trás.
  await menu(t, '#g-grande', 'Ver em 100%');
  await ate(() => barra.js('!document.querySelector("#visor").hidden'), 'visor aberto', 60000);
  await barra.clicar('#fechar-visor'); await fechado(); await dormir(1500);
  confere('fechar no meio do carregamento não deixa imagem', await barra.js('document.querySelector("#lados").childElementCount === 0 && document.querySelector("#fundo").hidden'));

  // Foto pequena, sozinha: não é esticada.
  await menu(t, '#g-alfa', 'Ver em 100%');
  await aberto(); [f] = await fotos();
  confere('foto pequena não é esticada', f.escala <= 1.0001, f.texto);
  await barra.clicar('#fechar-visor'); await fechado();

  // Comparar: escolhe uma, depois a outra.
  await menu(t, '#g-grande', 'Comparar');
  await ate(async () => (await t.sombra()).some((x) => x.texto.startsWith('Agora escolha a segunda foto')), 'bandeja');
  await salvar(t, 'v-escolha');
  await t.clicar('#g-grande', 'right');
  confere('a mesma foto não compara com ela mesma', !(await t.sombra()).some((x) => x.texto === 'Comparar com a escolhida'));
  await t.tecla('Escape', 'Escape', 27);
  await menu(t, '#g-alfa', 'Comparar com a escolhida');
  await aberto();
  let [a, b] = await fotos();
  confere('abre as duas inteiras, lado a lado', a.w === 9984 && b.w !== a.w && a.rw <= a.lw + 1 && b.rw <= b.lw + 1 && b.lx > a.lx + a.lw - 1, `${a.texto} | ${b.texto}`);
  await salvar(barra, 'v-lado-a-lado');
  await roda(a.lx + a.lw * .4, a.ly + a.lh * .45, -900); await dormir(150);
  [a, b] = await fotos();
  confere('o zoom em uma vale para a outra', perto(a.x, b.x) && perto(a.y, b.y) && a.rw > a.lw * 3 && b.rw > b.lw * 3, `${a.x.toFixed(3)} ${b.x.toFixed(3)}`);
  await barra.mouse('mouseMoved', b.lx + 200, b.ly + 200, { button: 'none' }); await barra.mouse('mousePressed', b.lx + 200, b.ly + 200); await barra.mouse('mouseMoved', b.lx + 120, b.ly + 150, { buttons: 1 }); await barra.mouse('mouseReleased', b.lx + 120, b.ly + 150);
  const [a2, b2] = await fotos();
  confere('arrastar uma leva a outra junto', a2.x > a.x && perto(a2.x, b2.x) && perto(a2.y, b2.y));
  await salvar(barra, 'v-zoom-junto');
  // Janela em pé: uma em cima da outra.
  await barra.manda('Emulation.setDeviceMetricsOverride', { width: 620, height: 900, deviceScaleFactor: 1, mobile: false }); await dormir(250);
  const [c, d] = await fotos();
  confere('janela estreita empilha as fotos', d.ly > c.ly + c.lh - 1 && perto(c.lx, d.lx, 1) && perto(c.x, d.x));
  confere('nada passa da largura', await barra.js('document.documentElement.scrollWidth <= innerWidth && document.querySelector("#fechar-visor").getBoundingClientRect().right <= innerWidth'));
  await salvar(barra, 'v-em-pe');
  await barra.clicar('#ver-real'); await barra.manda('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 1, mobile: false }); await dormir(250);
  confere('100% continua 100% quando a janela muda', perto((await fotos())[0].escala, 1, .0001));
  await barra.manda('Emulation.clearDeviceMetricsOverride');
  await barra.tecla('Escape', 'Escape', 27); await fechado();
  confere('a bandeja some depois de comparar', !(await t.sombra()).some((x) => x.texto.startsWith('Agora escolha')));

  // O mesmo pelo menu Use photo do site, e a desistência.
  await t.js('versao="rail"'); await t.clicar('#g-grande');
  await ate(async () => (await t.sombra()).some((x) => x.texto === 'Copiar original'), 'painel da foto');
  await t.clicar('[data-testid=generation-use-menu]');
  await ate(async () => (await t.sombra()).some((x) => x.texto === 'Ver em 100%'), 'itens no menu do site');
  await salvar(t, 'v-use-photo');
  await t.clicarSombra('Comparar');
  await ate(async () => (await t.sombra()).some((x) => x.texto.startsWith('Agora escolha')), 'bandeja pelo menu');
  await t.tecla('Escape', 'Escape', 27);
  confere('Esc desiste da comparação', !(await t.sombra()).some((x) => x.texto.startsWith('Agora escolha')));

  // Permissões: o site não lê imagens do visor nem abre o que não entregou.
  confere('site não lê o visor', (await t.js('__TAURI_INTERNALS__.invoke("visor_imagem",{n:0}).then(()=>"LEU",()=>"negado")')) === 'negado');
  confere('foto que o app não tem é recusada', (await t.js('__TAURI_INTERNALS__.invoke("visor_abrir",{urls:["https://gcdn.picsart.com/orig/outra"]}).then(()=>"ABRIU",e=>e)')) === 'entrega');
  confere('sem erros nas telas', !barra.erros.length && !t.erros.length, [...barra.erros, ...t.erros].join('\n'));
  await fechar();
} catch (e) { falhou(e.stack); if (barra) await salvar(barra, 'falha').catch(() => {}); } finally { terminar(); }
