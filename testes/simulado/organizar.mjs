// Créditos por conta, blocos de prompt, modo foco e etiquetas, de ponta a ponta contra o site simulado.
// Uso: node organizar.mjs <app.exe> <pasta-com-cert-e-imagens> <pasta-de-saida>
import { ate, dormir, ligar, telas } from './cdp.mjs';
import * as p from './preparar.mjs';
const { abrir, confere, entrar, falhou, fechar, PORTA, salvar, telaNova, terminar } = p;

let t, painel;
const T = (id) => `[data-testid=${id}]`;
const naBarra = (s) => p.barra.js(s);
const abaDe = (nome) => `[...document.querySelectorAll('#abas button')].find(b=>b.innerText.trim()===${JSON.stringify(nome)})`;
const clicarTexto = async (sel, texto, ms) => {
  const c = await ate(() => painel.js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.innerText.trim().startsWith(${JSON.stringify(texto)}));if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`), 'botão ' + texto);
  if (ms) await painel.segurarEm(...c, ms); else await painel.clicarEm(...c);
};
const preencher = async (sel, v) => { await painel.clicar(sel); await painel.js(`document.querySelector(${JSON.stringify(sel)}).select()`); await painel.digitar(v); };
const ligarPainel = async () => { painel = await ligar(await ate(async () => (await telas(PORTA)).find((x) => x.url.includes('painel.html')), 'painel')); await ate(() => painel.js('!!document.querySelector("#itens, form")'), 'painel desenhado'); };
const texto = () => t.js('ctx.prompt.trim()');
const marcado = (nome) => painel.js(`[...document.querySelectorAll('.ficha')].find(b=>b.innerText===${JSON.stringify(nome)})?.ariaPressed`);
const trecho = (nome) => painel.js(`[...document.querySelectorAll('.ficha')].find(b=>b.innerText===${JSON.stringify(nome)}).title`);
const naGrade = (id) => t.js(`document.querySelector('${id}').parentElement.getAttribute('data-mp-etiquetas')||''`);
const visivel = (sel) => t.js(`!!document.querySelector('${sel}')?.offsetWidth`);

try {
  await abrir();
  t = await telaNova();
  await p.emPortugues();

  // ---------- Créditos ----------
  confere('sem entrar, nenhum saldo', !(await naBarra('!!document.querySelector(".saldo")')));
  await entrar(t, 'conta_um');
  confere('saldo ao lado do nome', await ate(() => naBarra('document.querySelector(".saldo")?.innerText.trim()==="1.239"'), 'saldo'));
  confere('renovação na dica', (await naBarra('document.querySelector(".conta").title')).includes('Créditos: 1.239 · Renova em 1'));
  await salvar(p.barra, 'o-barra');
  await p.barra.clicar('#adicionar');
  const t2 = await telaNova();
  await entrar(t2, 'conta_2');
  await ate(() => naBarra('document.querySelector(".saldo")?.innerText.trim()==="40"'), 'saldo da segunda');
  confere('cada conta com o seu', (await naBarra('[...document.querySelectorAll(".conta")].map(c=>c.title).join("|")')).match(/1\.239.*\|.*Créditos: 40$/s) !== null);
  // Outra pessoa na mesma conta: o saldo antigo não pode ficar no nome novo.
  await t2.js("pedirSaldo=()=>{};document.cookie='u=outra;max-age=99;path=/;secure';pinta()");
  confere('saldo some quando a pessoa muda', await ate(() => naBarra('document.querySelector("[aria-selected=true]").innerText.includes("@outra")&&!document.querySelector(".saldo")'), 'sem saldo'));
  confere('saldo falso é recusado', (await t2.js('__TAURI_INTERNALS__.invoke("creditos",{saldo:-5,renova:null}).then(()=>"ACEITOU",()=>"recusou")')) === 'recusou');
  await p.barra.clicar('.conta:nth-child(1)');
  await p.barra.clicar('#abrir-config');
  await ate(() => naBarra('!!document.querySelector("#categorias button")'), 'configurações');
  await naBarra(`[...document.querySelectorAll('#categorias button')].find(b=>b.innerText==='Contas').click()`);
  confere('saldo em Configurações', await ate(() => naBarra('document.querySelector("#corpo").innerText.includes("Créditos: 1.239")'), 'saldo em Contas'));
  await salvar(p.barra, 'o-contas');
  await p.barra.clicar('#fechar-x');

  // ---------- Blocos ----------
  await t.clicar(T('mode-tab-image'));
  await ate(async () => (await t.sombra()).some((x) => x.texto === 'Prompts'), 'fileira', 12000);
  await dormir(400); // a fileira empurra o campo ao entrar
  await t.js("document.querySelector('#editor').textContent='um gato na janela';leu()");
  await ate(async () => (await texto()) === 'um gato na janela', 'texto digitado', 3000);
  await dormir(700);
  await t.tecla('ArrowUp', 'ArrowUp', 38, 2);
  await ligarPainel();
  confere('cinco abas sem nome cortado', await painel.js("(()=>{const s=[...document.querySelectorAll('#abas span')];return s.length===5&&s.every(x=>x.scrollWidth<=x.clientWidth)})()"));
  await painel.js(`${abaDe('Blocos')}.click()`);
  await ate(() => painel.js("document.querySelectorAll('.grupo').length===8"), 'oito grupos');
  const fotos = () => painel.js("Promise.all([...document.querySelectorAll('.ficha img')].map(async i=>{i.loading='eager';await i.decode();return i.naturalWidth})).then(l=>l.filter(x=>x===800||x===480).length)");
  confere('cada bloco de fábrica com a sua foto', (await fotos()) === 98, String(await fotos()));
  await salvar(painel, 'o-blocos-fotos');
  await painel.js("(()=>{const b=document.querySelector('#busca');b.value='epoca';b.dispatchEvent(new InputEvent('input'))})()");
  confere('busca pelo grupo, mesmo sem acento', await ate(() => painel.js("document.querySelectorAll('.grupo').length===1&&document.querySelectorAll('.ficha').length===15"), 'só os de época', 3000).catch(() => false));
  await salvar(painel, 'o-blocos-epoca');
  await painel.js("(()=>{const b=document.querySelector('#busca');b.value='';b.dispatchEvent(new InputEvent('input'))})()");
  const modos = () => painel.js("[...document.querySelectorAll('.alternar button')].map(b=>b.title+' '+b.ariaPressed).join('|')");
  confere('ícones ficam ao lado da busca', await painel.js("(()=>{const a=document.querySelector('#busca').getBoundingClientRect(),b=document.querySelector('.alternar').getBoundingClientRect();return b.left>=a.right&&Math.abs((a.top+a.bottom)-(b.top+b.bottom))<4&&a.width>150})()"));
  confere('miniaturas já vêm ligadas', (await modos()) === 'Ver miniaturas true|Ver só os nomes false', await modos());
  await painel.clicar('.alternar [title="Ver só os nomes"]');
  confere('sem as fotos ficam só os nomes', await ate(() => painel.js("document.querySelectorAll('.ficha').length===98&&!document.querySelector('.ficha img')"), 'só nomes', 5000).catch(() => false));
  await salvar(painel, 'o-blocos-nomes');
  await painel.clicar('.alternar [title="Ver miniaturas"]');
  await ate(() => painel.js("!!document.querySelector('.ficha img')"), 'fotos de volta');
  // A lupa abre a foto grande, com o texto inteiro. Esc fecha só ela, e o botão põe o bloco no prompt.
  await painel.clicar('.com-lupa .sobre-foto');
  await ate(() => painel.js("!!document.querySelector('dialog[open] img')?.complete"), 'foto grande');
  await dormir(200);
  await salvar(painel, 'o-bloco-ampliado');
  confere('foto grande cabe no painel, com o texto do bloco', await painel.js("(()=>{const j=document.querySelector('dialog[open]'),i=j.querySelector('img').getBoundingClientRect();return i.width>300&&i.right<=innerWidth&&j.querySelector('p').innerText===document.querySelector('.ficha').title})()"));
  await painel.tecla('Escape', 'Escape', 27);
  confere('Esc fecha só a foto', await ate(() => painel.js("!document.querySelector('dialog')&&!!document.querySelector('.ficha')"), 'fechou', 3000).catch(() => false));
  await painel.clicar('.com-lupa .sobre-foto');
  await clicarTexto('dialog .pilula', 'Pôr no prompt');
  const doPrimeiro = await painel.js("document.querySelector('.ficha').title");
  confere('dá para usar o bloco pela foto grande', await ate(async () => (await texto()) === `um gato na janela, ${doPrimeiro}`, 'bloco pela foto', 5000).catch(() => false), await texto());
  await clicarTexto('.ficha', await painel.js("document.querySelector('.ficha').innerText"));
  await ate(async () => (await texto()) === 'um gato na janela', 'voltou', 5000);
  const nomes = await painel.js("[...document.querySelectorAll('.grupo')].slice(0,3).map(g=>g.querySelector('.ficha').innerText)");
  const [a, b, c] = await Promise.all(nomes.map(trecho));
  await clicarTexto('.ficha', nomes[0]);
  confere('bloco entra no fim do texto', await ate(async () => (await texto()) === `um gato na janela, ${a}`, 'primeiro bloco', 5000).catch(() => false), await texto());
  // Dois cliques seguidos, sem esperar: nenhum se perde.
  await clicarTexto('.ficha', nomes[1]);
  await clicarTexto('.ficha', nomes[2]);
  confere('cliques seguidos não se perdem', await ate(async () => (await texto()) === `um gato na janela, ${a}, ${b}, ${c}`, 'três blocos', 6000).catch(() => false), await texto());
  confere('blocos usados ficam marcados', await ate(async () => (await Promise.all(nomes.map(marcado))).every((x) => x === 'true'), 'marcados', 5000).catch(() => false));
  await salvar(painel, 'o-blocos');
  await salvar(t, 'o-blocos-site');
  await clicarTexto('.ficha', nomes[1]);
  confere('segundo clique tira só ele', await ate(async () => (await texto()) === `um gato na janela, ${a}, ${c}`, 'tirar', 5000).catch(() => false), await texto());
  confere('e desmarca', await ate(async () => (await marcado(nomes[1])) === 'false', 'desmarcado', 4000).catch(() => false));
  await t.js("document.querySelector('#editor').textContent='';leu()");
  await dormir(700);
  await clicarTexto('.ficha', nomes[0]);
  await ate(async () => (await texto()) === a, 'campo vazio recebe o bloco', 5000);
  await clicarTexto('.ficha', nomes[0]);
  confere('campo volta a ficar vazio', await ate(async () => (await texto()) === '', 'vazio', 5000).catch(() => false), await texto());

  await clicarTexto('.pilula', 'Novo bloco');
  await preencher('form input', 'Mármore');
  await preencher('form textarea', 'polished marble\nsurface');
  await clicarTexto('form .pilula', 'Salvar');
  await ate(() => trecho('Mármore').then((x) => x === 'polished marble surface'), 'bloco novo');
  confere('bloco novo vira uma linha só', true);
  confere('bloco da pessoa mostra o próprio texto', await painel.js("document.querySelector('.ficha .trecho')?.dataset.texto==='polished marble surface'"));
  await clicarTexto('.pilula', 'Editar');
  await clicarTexto('.ficha', 'Mármore');
  await salvar(painel, 'o-bloco-editar');
  await clicarTexto('form .pilula', 'Excluir', 1100);
  await ate(async () => (await marcado('Mármore')) === undefined, 'excluído');
  await clicarTexto('#recado .pilula', 'Desfazer');
  confere('excluir tem desfazer', await ate(async () => (await marcado('Mármore')) !== undefined, 'voltou', 4000).catch(() => false));
  await clicarTexto('.pilula', 'Concluir');

  // ---------- Etiquetas ----------
  const menuAberto = async () => (await t.sombra()).some((x) => x.tag === 'BUTTON' && x.texto === 'Aprovada');
  await t.clicar('#g-grande', 'right');
  await ate(menuAberto, 'menu com etiquetas');
  await t.clicarSombra('Aprovada');
  confere('foto marcada na grade', await ate(async () => (await naGrade('#g-grande')) === '1', 'marca', 5000).catch(() => false), await naGrade('#g-grande'));
  confere('a faixa aparece por cima da foto, sem mudar o tamanho dela', await t.js("(()=>{const m=document.querySelector('#g-grande').parentElement,c=getComputedStyle(m,'::after');return c.height==='6px'&&c.position==='absolute'&&c.backgroundImage.includes('gradient')&&m.offsetHeight===80&&document.querySelector('#g-grande').offsetHeight===80})()"));
  confere('a miniatura da pasta não ganha faixa', (await naGrade('#pasta')) === '');
  confere('menu continua aberto para marcar outra', await menuAberto());
  await t.clicarSombra('Refazer');
  await ate(async () => (await naGrade('#g-grande')) === '1-2', 'segunda marca', 5000);
  await salvar(t, 'o-menu');
  await t.clicarSombra('Refazer');
  confere('outro clique tira', await ate(async () => (await naGrade('#g-grande')) === '1', 'tirou', 5000).catch(() => false));
  confere('a foto não muda de tamanho na grade', await t.js("document.querySelector('#g-grande').offsetHeight===80&&document.querySelector('#g-grande').offsetWidth===120"));
  await t.clicarSombra('Nova');
  await ate(() => painel.js("document.querySelectorAll('.cores input').length===8"), 'formulário da etiqueta');
  await preencher('form input', 'Cliente Ação');
  await painel.clicar('.cores input:nth-child(5)');
  await salvar(painel, 'o-etiqueta-nova');
  await clicarTexto('form .pilula', 'Salvar');
  confere('etiqueta nova já entra na foto', await ate(async () => (await naGrade('#g-grande')) === '1-3', 'etiqueta nova', 5000).catch(() => false), await naGrade('#g-grande'));
  await t.clicar('#g-alfa', 'right');
  await ate(menuAberto, 'menu');
  await t.clicarSombra('Refazer');
  await t.tecla('Escape', 'Escape', 27);
  confere('foto aparece na lista', await ate(() => painel.js("document.querySelectorAll('.grade .miniatura').length===2"), 'duas fotos', 5000).catch(() => false));
  await ate(() => painel.js("[...document.querySelectorAll('.grade img')].every(i=>i.complete&&i.naturalWidth)&&document.querySelectorAll('.grade img').length===2"), 'miniaturas');
  await salvar(painel, 'o-fotos');
  await clicarTexto('.ficha.etiqueta', 'Cliente');
  confere('filtro por etiqueta', await ate(() => painel.js("document.querySelectorAll('.grade .miniatura').length===1"), 'uma foto', 4000).catch(() => false));
  await painel.clicar('.grade .miniatura');
  await ate(() => painel.js("!!document.querySelector('.miniatura.grande')"), 'detalhe');
  await dormir(300);
  await salvar(painel, 'o-foto');
  await clicarTexto('.pilula', 'Ver em 100%');
  confere('ver em 100% a partir da lista', await ate(() => naBarra('!document.querySelector("#visor").hidden'), 'visor', 30000).catch(() => false));
  await naBarra('document.querySelector("#fechar-visor").click()');
  await clicarTexto('.pilula', 'Voltar');
  await painel.clicar('.icone[title^="Editar “Cliente"]');
  confere('excluir etiqueta diz quantas fotos perde', await painel.js("document.querySelector('form').innerText.includes('1 nesta')"));
  await clicarTexto('form .pilula', 'Excluir', 250);
  confere('um toque curto não exclui e explica', await painel.js("!!document.querySelector('form') && document.querySelector('#recado').innerText.startsWith('Segure')"));
  await salvar(painel, 'o-segurar');
  await clicarTexto('form .pilula', 'Excluir', 1100);
  confere('etiqueta excluída sai da foto', await ate(async () => (await naGrade('#g-grande')) === '1', 'saiu', 5000).catch(() => false), await naGrade('#g-grande'));
  confere('fotos de outra conta não aparecem nesta', (await t2.js("document.querySelectorAll('[data-mp-etiquetas]').length")) === 0);
  // Texto no maior tamanho e nas quatro línguas: nenhum nome de aba cortado e nada para os lados.
  await naBarra('__TAURI_INTERNALS__.invoke("definir",{chave:"fonte",valor:"muito-grande"})');
  await naBarra('__TAURI_INTERNALS__.invoke("definir",{chave:"tema",valor:"claro"})');
  const cortes = [];
  for (const l of ['pt-PT', 'en', 'es', 'pt-BR']) {
    await naBarra(`__TAURI_INTERNALS__.invoke("definir",{chave:"idioma",valor:"${l}"})`);
    await ate(() => painel.js(`document.documentElement.lang==='${l}'`), 'idioma ' + l);
    // Os exemplos que vieram com o app acompanham o idioma, também na página.
    const nomes = { 'pt-PT': 'Rápido', en: 'No background', es: 'Predeterminado', 'pt-BR': 'Sem fundo' };
    confere(`exemplos em ${l}`, await ate(async () => (await t.sombra()).some((x) => x.tag === 'BUTTON' && x.texto === nomes[l]), 'perfil em ' + l, 5000).catch(() => false), JSON.stringify((await t.sombra()).filter((x) => x.tag === 'BUTTON').map((x) => x.texto).slice(0, 12)));
    for (const n of [2, 4]) {
      await painel.js(`document.querySelector('#abas button:nth-child(${n})').click()`);
      await dormir(400);
      if (l === 'es' || l === 'pt-BR') await salvar(painel, `o-grande-${l}-${n}`);
      if (await painel.js("[...document.querySelectorAll('#abas span')].some(x=>x.scrollWidth>x.clientWidth)||document.querySelector('#lista').scrollWidth>document.querySelector('#lista').clientWidth")) cortes.push(l + n);
    }
  }
  await salvar(p.barra, 'o-barra-grande');
  confere('texto muito grande cabe nas quatro línguas', !cortes.length, cortes.join());
  await naBarra('__TAURI_INTERNALS__.invoke("definir",{chave:"fonte",valor:"medio"})');
  await naBarra('__TAURI_INTERNALS__.invoke("definir",{chave:"tema",valor:"escuro"})');
  await painel.tecla('Escape', 'Escape', 27);
  await dormir(500);

  // ---------- Modo foco ----------
  const antes = await t.js("document.querySelector('#principal').getBoundingClientRect().left");
  await salvar(t, 'o-foco-antes');
  await t.tecla('F', 'KeyF', 70, 10);
  confere('menu e agente saem da frente', await ate(async () => !(await visivel('#menu')) && !(await visivel(T('agent-panel'))), 'foco', 4000).catch(() => false));
  confere('o espaço do menu é aproveitado', (await t.js("document.querySelector('#principal').getBoundingClientRect().left")) <= antes - 150);
  confere('botão da barra acompanha', await ate(() => naBarra('document.querySelector("#foco").ariaPressed==="true"'), 'botão', 3000).catch(() => false));
  await dormir(300);
  await salvar(t, 'o-foco');
  await salvar(p.barra, 'o-foco-barra');
  confere('o app continua sabendo quem está na conta', await t.js("document.querySelector('#quem').textContent==='@conta_um'") && (await naBarra('document.querySelector(".conta b").innerText')) === '@conta_um');
  await t.clicar('#abre-agente');
  confere('um clique já mostra o agente escondido pelo foco', await ate(() => visivel(T('agent-panel')), 'agente', 3000).catch(() => false));
  await t.clicar('#abre-agente');
  confere('e o seguinte fecha', await ate(async () => !(await visivel(T('agent-panel'))), 'agente fechado', 3000).catch(() => false));
  await t.clicar('#abre-agente');
  confere('agente aberto durante o foco aparece', await ate(() => visivel(T('agent-panel')), 'agente', 3000).catch(() => false));
  await t.js("window.antiga=1;setTimeout(()=>location.reload(),50)");
  await ate(() => t.js("window.antiga===undefined&&!!document.querySelector('#g-grande')&&!document.querySelector('[data-mp-carregando=\"\"]')"), 'página nova', 25000);
  confere('foco continua depois de recarregar', !(await visivel('#menu')) && !(await visivel(T('agent-panel'))));
  await t.js("document.activeElement.blur()");
  await t.tecla('b', 'KeyB', 66, 2);
  confere('pedir o menu do site sai do foco', await ate(() => visivel('#menu'), 'menu de volta', 4000).catch(() => false));
  confere('e o site não o fecha', await t.js("!!document.querySelector('[data-testid=boards-sidebar-hide-button]')") && await naBarra('document.querySelector("#foco").ariaPressed==="false"'));
  confere('agente volta', await visivel(T('agent-panel')));
  // Menu já fechado no site: com o foco ligado, um clique nele abre de verdade.
  await t.clicar(T('boards-sidebar-hide-button'));
  await p.barra.clicar('#foco');
  await ate(async () => !(await visivel(T('agent-panel'))), 'foco pela barra');
  await t.clicar(T('boards-sidebar-show-button'));
  confere('abrir o menu pelo site também sai do foco', await ate(async () => (await visivel('#menu')) && (await visivel(T('agent-panel'))), 'menu aberto', 4000).catch(() => false));

  // ---------- Depois de fechar ----------
  confere('nunca apertou Generate', (await t.js('gerados.length')) === 0 && (await t2.js('gerados.length')) === 0);
  confere('sem erros nas telas', ![p.barra, t, t2, painel].some((x) => x.erros.length), [p.barra, t, t2, painel].flatMap((x) => x.erros).join('\n'));
  await fechar();
  await abrir();
  confere('saldo lembrado ao abrir de novo', await ate(() => naBarra('document.querySelector(".conta").title.includes("Créditos: 1.239")'), 'saldo', 5000).catch(() => false));
  t = await telaNova();
  confere('etiqueta lembrada ao abrir de novo', await ate(async () => (await naGrade('#g-grande')) === '1', 'marca', 12000).catch(() => false));
  await fechar();
} catch (e) { falhou(e.stack); if (t) await salvar(t, 'falha').catch(() => {}); if (painel) await salvar(painel, 'falha-painel').catch(() => {}); } finally { terminar(); }
