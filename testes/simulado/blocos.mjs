// Regras dos blocos de prompt: juntar sem repetir, tirar só o que é do bloco e avisar quando dois não combinam.
// Uso: node --test testes/simulado/blocos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { frasesDe, temBloco, trocarBloco } from '../../ui/blocos.js';
import { conflitos, escolhidos } from '../../ui/escolhidos.js';

const fabrica = JSON.parse(fs.readFileSync('src-tauri/fabrica.json', 'utf8')).blocos.map((b) => ({
  ...b, nome: [b.nome].flat()[0], video: b.video && b.texto.split(', ').map((f) => b.video.find(([de]) => de === f)?.[1] ?? f).join(', '),
}));
const por = (texto, ...blocos) => blocos.reduce((s, b) => trocarBloco(s, b, blocos).texto, texto);

test('o bloco só conta quando está inteiro', () => {
  assert.ok(temBloco('casa, luz suave, mármore', 'luz suave'));
  assert.ok(temBloco('luz suave.', 'luz suave'));
  assert.ok(!temBloco('casa, luz suave da manhã', 'luz suave'));
  assert.ok(!temBloco('casa, luz suave', 'luz suave, sombra leve'));
  assert.ok(!temBloco('casa', ''));
  assert.ok(!temBloco('casa, f/2.8, 16:9', 'f/2') && !temBloco('casa, f/2.8', '8') && !temBloco('16:9', '16'));
  assert.ok(temBloco('casa, 1,5 m, fim', '1,5 m, fim') && temBloco('às 16: luz', 'luz'));
});

test('juntar não repete a frase que dois blocos têm', () => {
  assert.deepEqual(trocarBloco('um gato', 'a, b'), { texto: 'um gato, a, b', fim: ', a, b' });
  assert.equal(por('um gato', 'a, b', 'b, c'), 'um gato, a, b, c');
  assert.deepEqual(trocarBloco('', 'a, b'), { texto: 'a, b', fim: 'a, b' });
  assert.equal(trocarBloco('Um gato.', 'a').texto, 'Um gato. a');
});

test('tirar um bloco deixa a frase que é também de outro', () => {
  assert.equal(trocarBloco('um gato, a, b, c', 'a, b', ['b, c']).texto, 'um gato, b, c');
  assert.equal(trocarBloco('um gato, b, c', 'b, c', ['a, b']).texto, 'um gato');
  assert.equal(trocarBloco('a, b, um gato', 'a, b').texto, 'um gato');
  // Um bloco inteiro dentro de outro: o clique tira mesmo assim.
  assert.equal(trocarBloco('a, b', 'a', ['a, b']).texto, 'b');
});

test('escolhidos na ordem do prompt, também com o texto de vídeo', () => {
  const [a, b, c] = [{ texto: 'x, a' }, { texto: 'x, b', video: 'x, v' }, { texto: 'c' }];
  assert.deepEqual(escolhidos('gato, x, v, a', [a, b, c]), [b, a]);
});

test('dois do mesmo tipo avisam; os que combinam, não', () => {
  const de = (...minis) => conflitos(minis.map((m) => fabrica.find((b) => b.mini === m))).map(([tipo, l]) => [tipo, l.map((b) => b.mini)]);
  assert.deepEqual(de('manha', 'fim-de-tarde', 'portra'), [['luz', ['manha', 'fim-de-tarde']]]);
  assert.deepEqual(de('manha', 'contraluz', 'macro', 'de-cima', 'mov-orbita', 'mov-lenta'), []);
  assert.deepEqual(de('mov-orbita', 'mov-parada', 'mov-lenta', 'mov-timelapse').map(([t]) => t), ['movimento', 'ritmo']);
  assert.deepEqual(conflitos([{ grupo: 'outros' }, { grupo: 'outros' }]), []);
});

test('nos blocos de fábrica, um nunca parece escolhido por causa dos outros', () => {
  for (const qual of [(b) => b.texto, (b) => b.video || b.texto]) {
    const donos = {};
    for (const b of fabrica) for (const f of frasesDe(qual(b))) (donos[f] ??= []).push(b.mini);
    for (const b of fabrica) assert.ok(frasesDe(qual(b)).some((f) => donos[f].length === 1), b.mini);
    // Todos juntos e depois tirados: o texto da pessoa volta igual.
    const textos = fabrica.map(qual), cheio = por('um gato na janela', ...textos);
    assert.equal(new Set(frasesDe(cheio)).size, frasesDe(cheio).length);
    assert.equal(textos.reduce((s, x) => trocarBloco(s, x, textos).texto, cheio), 'um gato na janela');
  }
});
