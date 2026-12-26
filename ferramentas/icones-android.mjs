// Passa os ícones do app (`ui/icones/*.svg`) para o formato do Android. Rodar de novo quando um ícone mudar.
// Uso: node ferramentas/icones-android.mjs
import fs from 'node:fs';

const SAIDA = 'android/app/src/main/res/drawable';
// Só os que o celular usa, e os que só ele tem.
const USADOS = 'celular qr sincronizar sincronizar-certo sincronizar-erro adicionar-conta blocos buscar campo configuracoes creditos duplicar editar estrela facebook fechar fotos github historico info instagram mail pc perfis prompts recarregar recomecar regras salvar-atual voltar'.split(' ');
const PROPRIOS = {
  menu: ['M10 4.500h.01M10 10h.01M10 15.500h.01'],
  baixar: ['M10 3v9', 'M6.500 8.700 10 12.200l3.500-3.500', 'M3.500 13.500v1A2.500 2.500 0 0 0 6 17h8a2.500 2.500 0 0 0 2.500-2.500v-1'],
  copiar: ['M9.500 7h5A2.500 2.500 0 0 1 17 9.500v5a2.500 2.500 0 0 1-2.500 2.500h-5A2.500 2.500 0 0 1 7 14.500v-5A2.500 2.500 0 0 1 9.500 7Z', 'M13 4.500A1.500 1.500 0 0 0 11.500 3h-6A2.500 2.500 0 0 0 3 5.500v6A1.500 1.500 0 0 0 4.500 13'],
  excluir: ['M4 5.500h12M8 5.500V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.500', 'M5.500 5.500l.6 9.600A2 2 0 0 0 8.100 17h3.800a2 2 0 0 0 2-1.900l.6-9.600', 'M8.500 8.500v5M11.500 8.500v5'],
  subir: ['M10 16V4M5 9l5-5 5 5'], descer: ['M10 4v12M5 11l5 5 5-5'], abrir: ['M5.500 8l4.500 4.500L14.500 8'], seguir: ['M8 5.500l4.500 4.500L8 14.500'],
  certo: ['M4.500 10.500l3.500 3.500 7.500-8'],
};
const n = (s, k) => Number(new RegExp(` ${k}="([^"]+)"`).exec(s)?.[1] || 0);
const caminhos = (svg) => [...svg.matchAll(/<(path|circle|rect)([^>]*)>/g)].map(([, tipo, a]) => {
  if (tipo === 'path') return / d="([^"]+)"/.exec(a)[1];
  if (tipo === 'circle') { const [x, y, r] = ['cx', 'cy', 'r'].map((k) => n(a, k)); return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
  const [x, y, w, h, r] = ['x', 'y', 'width', 'height', 'rx'].map((k) => n(a, k));
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
});
const vetor = (partes, lado, traco) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="${lado}" android:viewportHeight="${lado}" android:tint="?android:attr/textColorPrimary">
${partes.map((d) => `  <path android:pathData="${d}" android:strokeColor="#FFF" android:strokeWidth="${traco}" android:strokeLineCap="round" android:strokeLineJoin="round" />`).join('\n')}
</vector>
`;
fs.mkdirSync(SAIDA, { recursive: true });
for (const nome of USADOS) {
  const svg = fs.readFileSync(`ui/icones/${nome}.svg`, 'utf8');
  const lado = Number(/viewBox="0 0 (\d+)/.exec(svg)[1]);
  fs.writeFileSync(`${SAIDA}/ic_${nome.replace(/-/g, '_')}.xml`, vetor(caminhos(svg), lado, /stroke-width="([\d.]+)"/.exec(svg)?.[1] || 1.5));
}
for (const [nome, partes] of Object.entries(PROPRIOS)) fs.writeFileSync(`${SAIDA}/ic_${nome}.xml`, vetor(partes, 20, 1.5));
console.log(`${USADOS.length + Object.keys(PROPRIOS).length} ícones em ${SAIDA}`);
