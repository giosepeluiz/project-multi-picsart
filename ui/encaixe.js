/**
 * Parte da imagem que cai dentro da caixa da forma, em área.
 * A imagem é um retângulo `w` × `h` com centro em (`cx`, `cy`) e girado; a caixa fica reta.
 */
export function areaComum(caixa, e) {
  const c = Math.cos(e.giro), s = Math.sin(e.giro);
  let p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = i * e.w / 2, y = j * e.h / 2; return [e.cx + x * c - y * s, e.cy + x * s + y * c]; });
  // Corta o polígono em cada um dos quatro lados da caixa.
  for (const [k, sinal, limite] of [[0, 1, caixa.x], [0, -1, caixa.x + caixa.w], [1, 1, caixa.y], [1, -1, caixa.y + caixa.h]]) {
    const dentro = (q) => sinal * (q[k] - limite) >= 0, fica = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (dentro(a)) fica.push(a);
      if (dentro(a) !== dentro(b)) { const f = (limite - a[k]) / (b[k] - a[k]); fica.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    });
    p = fica;
  }
  return Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
}

/** Junta ao lugar da imagem o que ele corta, deixa sobrar e distorce. */
export function medir(caixa, img, e) {
  const comum = areaComum(caixa, e), a = e.w / img.w, b = e.h / img.h;
  return { ...e, corte: Math.max(0, 1 - comum / (e.w * e.h)), sobra: Math.max(0, 1 - comum / (caixa.w * caixa.h)), distorcao: Math.max(a / b, b / a) };
}

/**
 * Calcula onde a imagem fica dentro da caixa da forma. Usado no editor e no script enviado ao Affinity.
 * @param {'preencher'|'caber'|'esticar'} modo
 * @param {{x:number,y:number,w:number,h:number}} caixa caixa da forma, já no ângulo dela
 * @param {{w:number,h:number}} img tamanho da imagem em pixels, já recortada
 * @param {number} giro giro da imagem em relação à forma, em radianos
 * @returns {{cx:number,cy:number,w:number,h:number,giro:number,corte:number,sobra:number,distorcao:number}}
 */
export function encaixar(modo, caixa, img, giro = 0) {
  for (const v of [caixa.w, caixa.h, img.w, img.h]) if (!(v > 0) || !Number.isFinite(v)) throw new Error('MEDIDA');
  const c = Math.abs(Math.cos(giro)), s = Math.abs(Math.sin(giro));
  // Quanto a imagem girada precisa ter para cobrir a caixa toda.
  let w = caixa.w * c + caixa.h * s, h = caixa.w * s + caixa.h * c;
  if (modo === 'preencher') { const e = Math.max(w / img.w, h / img.h); w = img.w * e; h = img.h * e; }
  else if (modo === 'caber') { const e = Math.min(caixa.w / (img.w * c + img.h * s), caixa.h / (img.w * s + img.h * c)); w = img.w * e; h = img.h * e; }
  else if (modo !== 'esticar') throw new Error('MODO');
  return medir(caixa, img, { cx: caixa.x + caixa.w / 2, cy: caixa.y + caixa.h / 2, w, h, giro });
}

/**
 * Posição escolhida à mão, em partes da caixa da forma: `[centro x, centro y, largura, altura]`, com o centro contado do canto dela.
 * Devolve o mesmo que `encaixar`.
 */
export function posicionar(livre, caixa, img, giro = 0) {
  const e = { cx: caixa.x + livre[0] * caixa.w, cy: caixa.y + livre[1] * caixa.h, w: livre[2] * caixa.w, h: livre[3] * caixa.h, giro };
  if (!Object.values(e).every(Number.isFinite) || !(e.w > 0 && e.h > 0)) throw new Error('MEDIDA');
  return medir(caixa, img, e);
}
