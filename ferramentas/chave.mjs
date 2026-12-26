// Cria, uma única vez, as duas chaves que assinam o app: node ferramentas/chave.mjs
// A das atualizações do PC e a do APK. Ficam só neste computador, fora do projeto. Guarde uma cópia da pasta: sem elas, quem já instalou não recebe versões novas.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { novaChave, textoDaPublica } from './assinatura.mjs';
import { ANDROID, ONDE } from './onde.mjs';

const publica = path.join(import.meta.dirname, '../src-tauri/atualizacao.pub');
for (const p of [ONDE, ANDROID]) fs.mkdirSync(path.dirname(p), { recursive: true });
if (!fs.existsSync(ONDE)) {
  fs.writeFileSync(ONDE, novaChave().export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  console.log('Chave das atualizações criada em', ONDE);
} else console.log('Já existe uma chave em', ONDE, '(não foi alterada)');
fs.writeFileSync(publica, textoDaPublica(crypto.createPrivateKey(fs.readFileSync(ONDE))) + '\n');
console.log('Chave pública gravada em src-tauri/atualizacao.pub');

const cofre = path.join(path.dirname(ANDROID), 'android.p12');
if (!fs.existsSync(ANDROID) && !fs.existsSync(cofre)) {
  const senha = crypto.randomBytes(24).toString('base64url'), nome = 'multi-picsart';
  const keytool = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/keytool') : 'keytool';
  // O nome no certificado aparece para quem baixa o APK: só o do app. A senha vai pelo ambiente, fora da linha de comando.
  execFileSync(keytool, ['-genkeypair', '-keystore', cofre, '-storetype', 'PKCS12', '-alias', nome, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500',
    '-dname', 'CN=Multi PicsArt', '-storepass:env', 'MP_SENHA'], { env: { ...process.env, MP_SENHA: senha }, stdio: 'inherit' });
  fs.writeFileSync(ANDROID, `arquivo=${cofre.replaceAll('\\', '/')}\nnome=${nome}\nsenha=${senha}\n`, { mode: 0o600, flag: 'wx' });
  console.log('Chave do Android criada em', cofre);
} else console.log('Já existe uma chave do Android em', path.dirname(ANDROID), '(não foi alterada)');
