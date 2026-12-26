// Leitura e troca dos campos dos prompts, sem abrir o app. Uso: node campos.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { desfazerCampo, lerCampos, mudarCampo, opcoesDe, preencher, sugerido, trocar, variaveisEm } from '../../ui/campos.js';

const nomes = (t) => lerCampos(t).campos.map((c) => c.nome);
const resumo = (t) => lerCampos(t).campos.map((c) => [c.nome, c.valor]);
const campo = (t, nome) => lerCampos(t).campos.find((c) => c.nome === nome);

const FORA = '# House numbers\nDOOR_NUMBER: [false]\nCAR_GATE_NUMBER: [false]\nPEDESTRIAN_GATE_NUMER: [false]\n\n# Camera\nWIDE_ANGLE_CAMERA: [true]';
const DENTRO = '[DOOR_NUMBER: false]\n[CAR_GATE_NUMBER: false]\n[PEDESTRIAN_GATE_NUMER: false]';
const NOME = 'DOOR_NUMBER: [DOOR_NUMBER]\nCAR_GATE_NUMBER: [CAR_GATE_NUMBER]';

test('valores iguais em variáveis diferentes: um campo para cada, com o nome e o grupo', () => {
  assert.deepEqual(resumo(FORA), [['DOOR_NUMBER', 'false'], ['CAR_GATE_NUMBER', 'false'], ['PEDESTRIAN_GATE_NUMER', 'false'], ['WIDE_ANGLE_CAMERA', 'true']]);
  assert.deepEqual(lerCampos(FORA).campos.map((c) => c.grupo), ['House numbers', 'House numbers', 'House numbers', 'Camera']);
  assert.equal(preencher(FORA, { CAR_GATE_NUMBER: 'true' }), FORA.replace('CAR_GATE_NUMBER: [false]', 'CAR_GATE_NUMBER: true').replace(/\[(\w+)\]/g, '$1'));
});
test('linha inteira entre colchetes: o nome continua no prompt', () => {
  assert.deepEqual(resumo(DENTRO), [['DOOR_NUMBER', 'false'], ['CAR_GATE_NUMBER', 'false'], ['PEDESTRIAN_GATE_NUMER', 'false']]);
  assert.equal(preencher(DENTRO, { DOOR_NUMBER: 'true' }), 'DOOR_NUMBER: true\nCAR_GATE_NUMBER: false\nPEDESTRIAN_GATE_NUMER: false');
});
test('nome repetido dentro continua como antes', () => {
  assert.deepEqual(resumo(NOME), [['DOOR_NUMBER', ''], ['CAR_GATE_NUMBER', '']]);
  assert.equal(preencher(NOME, { DOOR_NUMBER: 'true' }), 'DOOR_NUMBER: true\nCAR_GATE_NUMBER: [CAR_GATE_NUMBER]');
});
test('campos em frases continuam como antes', () => {
  const t = 'Bancada em [material], luz [hora do dia]. [outro] [ fim';
  assert.deepEqual(nomes(t), ['material', 'hora do dia', 'outro']);
  assert.equal(preencher(t, { material: '[hora do dia]', 'hora do dia': 'tarde ção' }), 'Bancada em [hora do dia], luz tarde ção. [outro] [ fim');
  assert.equal(preencher('[ material ][[hora]]', { material: '[hora]', hora: 'tarde ção' }), '[hora][tarde ção]');
  assert.equal(preencher('é]ç[', {}), 'é]ç[');
  assert.deepEqual(nomes('Luz: [hora do dia]\nCor: [cor]'), ['hora do dia', 'cor']);
  assert.deepEqual(nomes('"cores": ["vermelho","azul"]'), ['"vermelho","azul"']);
  assert.deepEqual(nomes('veja [https://exemplo.com/a] e [16:9]'), ['https://exemplo.com/a', '16:9']);
  assert.equal(nomes('[' + 'a'.repeat(61) + ']').length, 0);
});
test('valor sugerido no meio da frase: só o valor vai para o prompt', () => {
  const t = 'Bancada em [material: mármore], luz da manhã';
  assert.deepEqual(resumo(t), [['material', 'mármore']]);
  assert.equal(preencher(t, {}), 'Bancada em mármore, luz da manhã');
  assert.equal(preencher(t, { material: 'granito' }), 'Bancada em granito, luz da manhã');
  assert.equal(preencher('- [Luz: tarde]', { Luz: 'manhã' }), '- Luz: manhã');
});
test('rótulos com marcador, aspas, negrito, igual e vários na linha', () => {
  assert.deepEqual(resumo('- HDR: [true]\n1. **SKY**: [blue]\n"door_number": [false]\nSIZE = [10]\nA_1: [x], B_1: [y]\nEstilo: [auto]\n3D_LOOK: [on]'),
    [['HDR', 'true'], ['SKY', 'blue'], ['door_number', 'false'], ['SIZE', '10'], ['A_1', 'x'], ['B_1', 'y'], ['Estilo', 'auto'], ['3D_LOOK', 'on']]);
  assert.equal(preencher('"door_number": [false]', { door_number: 'true' }), '"door_number": true');
  assert.deepEqual(resumo('RATIO: [16:9]'), [['RATIO', '16:9']]);
});
test('mesmo nome: um campo só, ou dois se os valores forem diferentes', () => {
  assert.deepEqual(resumo('SIZE: [1]\nSIZE: [1]\nuse [SIZE]'), [['SIZE', '1']]);
  assert.equal(preencher('SIZE: [1]\nuse [SIZE]', { SIZE: '3' }), 'SIZE: 3\nuse 3');
  assert.deepEqual(resumo('# Carro\nSIZE: [1]\n# Casa\nSIZE: [2]'), [['SIZE', '1'], ['SIZE 2', '2']]);
  assert.equal(preencher('SIZE: [1]\nSIZE: [2]', { 'SIZE 2': '9' }), 'SIZE: 1\nSIZE: 9');
});
test('opções', () => {
  assert.deepEqual(opcoesDe('false'), ['true', 'false']);
  assert.deepEqual(opcoesDe('TRUE'), ['TRUE', 'FALSE']);
  assert.deepEqual(opcoesDe('Não'), ['Sim', 'Não']);
  assert.deepEqual(opcoesDe('auto | true|false|'), ['auto', 'true', 'false']);
  assert.deepEqual(opcoesDe('azul'), []);
  const c = campo('Luz: [suave|dura]', 'Luz');
  assert.deepEqual([c.inicial, c.opcoes], ['suave', ['suave', 'dura']]);
  assert.equal(preencher('Luz: [suave|dura]', {}), 'Luz: suave');
});
test('o que aparece ao usar', () => {
  const c = campo('A_B: [false]', 'A_B');
  assert.equal(sugerido({}, c), 'false');
  assert.equal(sugerido({ A_B: ['true'] }, c), 'true');
  assert.equal(sugerido({ A_B: ['talvez'] }, c), 'false', 'valor que saiu das opções');
  assert.equal(sugerido({ false: ['true'] }, c), 'false', 'valor guardado pela versão antiga sem saber de quem era');
  assert.equal(sugerido({ porta: ['azul'] }, campo('A_B: [porta]', 'A_B')), 'azul', 'nome antigo entre colchetes');
});
test('mudar nome e valor no texto', () => {
  const muda = (t, nome, o) => trocar(t, mudarCampo(t, campo(t, nome), o));
  assert.equal(muda('- A_B: [false], ok', 'A_B', { valor: 'true' }), '- A_B: [true], ok');
  assert.equal(muda('A_B: [A_B]', 'A_B', { valor: 'auto|true' }), 'A_B: [auto|true]');
  assert.equal(muda('A_B: [x]', 'A_B', { valor: '' }), 'A_B: [A_B]');
  assert.equal(muda('A_B: [x]\n[A_B]', 'A_B', { nome: 'C_D' }), 'C_D: [x]\n[C_D]');
  assert.equal(muda('[A_B:x]', 'A_B', { nome: 'C', valor: 'y' }), '[C:y]');
  assert.equal(muda('Estilo: [auto]', 'Estilo', { valor: 'suave' }), '[Estilo: suave]');
  assert.deepEqual(resumo('[Estilo: suave]'), [['Estilo', 'suave']]);
  assert.equal(muda('Foto de [objeto]', 'objeto', { nome: 'coisa' }), 'Foto de [coisa]');
});
test('voltar a ser texto', () => {
  const volta = (t, nome, v) => trocar(t, desfazerCampo(campo(t, nome), v));
  assert.equal(volta('A_B: [false]', 'A_B'), 'A_B: false');
  assert.equal(volta('[A_B: false]', 'A_B'), 'A_B: false');
  assert.equal(volta('Foto de [objeto]', 'objeto', 'xícara'), 'Foto de xícara');
  assert.equal(volta('Foto de [objeto]', 'objeto'), 'Foto de objeto');
});
test('trecho vira campo', () => {
  assert.equal(variaveisEm('# Casa\nDOOR_NUMBER: false\n\n- HDR: true \nTexto comum: explica tudo\nJA: [x]'), '# Casa\nDOOR_NUMBER: [false]\n\n- HDR: [true] \nTexto comum: explica tudo\nJA: [x]');
  assert.equal(variaveisEm('xícara azul'), null);
  assert.equal(variaveisEm('Foto: uma casa'), null);
});
test('texto longo não trava', () => {
  const t0 = performance.now();
  lerCampos('palavra '.repeat(2400) + '[a]'.repeat(200));
  assert.ok(performance.now() - t0 < 500);
});
