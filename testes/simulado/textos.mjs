// Confere se todo texto pedido pelas telas do PC e do Android existe nos quatro idiomas, com os mesmos campos entre chaves.
// Uso: node --test testes/simulado/textos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { novidades } from '../../ferramentas/notas.mjs';

const textos = JSON.parse(fs.readFileSync('ui/textos.json', 'utf8'));
const linguas = Object.keys(textos);
const ler = (pasta, fim) => fs.readdirSync(pasta, { recursive: true }).filter((f) => f.endsWith(fim)).map((f) => fs.readFileSync(`${pasta}/${f}`, 'utf8')).join('\n');

test('os quatro idiomas têm as mesmas chaves e os mesmos campos', () => {
  const campos = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [parte, base] of Object.entries(textos['pt-BR'])) {
    for (const l of linguas) {
      assert.deepEqual(Object.keys(textos[l][parte]).sort(), Object.keys(base).sort(), `${l}.${parte}`);
      for (const k of Object.keys(base)) if (typeof base[k] === 'string') assert.equal(campos(textos[l][parte][k]), campos(base[k]), `${l}.${parte}.${k}`);
    }
  }
});

test('tudo o que o Android pede existe', () => {
  const kt = ler('android/app/src/main/java', '.kt');
  const pt = textos['pt-BR'];
  const tem = (k) => ['movel', 'app', 'painel', 'pagina'].some((p) => pt[p][k]);
  // t("a"), t(if (x) "a" else "b") e códigos de erro.
  const pedidos = new Set([...kt.matchAll(/\bt\(([^()"]*(?:\([^()]*\)[^()"]*)*)"(\w+)"(?:\s*else(?: if \([^"]*\))? "(\w+)")*/g)].flatMap((m) => [m[2], m[3]]));
  for (const m of kt.matchAll(/\brecado\("(\w+)"|to t\("(\w+)"\)/g)) pedidos.add(m[1] || m[2]);
  for (const m of kt.matchAll(/\b(?:falha|erro)\("(\w+)"\)/g)) pedidos.add('erro_' + m[1]);
  // Só respondem à página do site; a pessoa nunca lê.
  const internos = ['erro_nome', 'erro_origem', 'erro_url'];
  const faltam = [...pedidos].filter((k) => k && !tem(k) && !internos.includes(k)).sort();
  assert.deepEqual(faltam, []);
});

test('as novidades do app saem das notas em texto simples', () => {
  assert.equal(novidades('# v1\r\n\r\n- 📱 **App**, na [release do Android](https://exemplo.com/a) e no `x.apk`.\r\nfora\r\n## ⬇️ Downloads\r\n- depois'), '• 📱 App, na release do Android e no x.apk.');
  for (const f of fs.readdirSync('docs/publicar').filter((n) => /^NOTAS-\d/.test(n))) {
    const n = novidades(fs.readFileSync(`docs/publicar/${f}`, 'utf8'));
    assert.ok(n.startsWith('• '), f);
    assert.doesNotMatch(n, /\]\(|https?:|\*\*|`/, f);
  }
});
