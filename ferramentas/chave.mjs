// Cria, uma única vez, a chave que assina as atualizações: node ferramentas/chave.mjs
// A chave privada fica só neste computador, fora do projeto. Guarde uma cópia: sem ela, quem já instalou o app não recebe versões novas.
import fs from 'node:fs';
import path from 'node:path';
import { ONDE } from './onde.mjs';
import { novaChave, textoDaPublica } from './assinatura.mjs';
import crypto from 'node:crypto';

const publica = path.join(import.meta.dirname, '../src-tauri/atualizacao.pub');
if (!fs.existsSync(ONDE)) {
  fs.mkdirSync(path.dirname(ONDE), { recursive: true });
  fs.writeFileSync(ONDE, novaChave().export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  console.log('Chave criada em', ONDE);
} else console.log('Já existe uma chave em', ONDE, '(não foi alterada)');
fs.writeFileSync(publica, textoDaPublica(crypto.createPrivateKey(fs.readFileSync(ONDE))) + '\n');
console.log('Chave pública gravada em src-tauri/atualizacao.pub');
