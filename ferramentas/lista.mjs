// Monta o latest.json de uma versão, com cada arquivo assinado: node ferramentas/lista.mjs 1.0.0
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assinar } from './assinatura.mjs';
import { ONDE } from './onde.mjs';

const versao = process.argv[2], raiz = path.join(import.meta.dirname, '..'), pasta = path.join(raiz, 'releases', 'v' + versao);
const repositorio = /^repository = "(.+)"$/m.exec(fs.readFileSync(path.join(raiz, 'src-tauri/Cargo.toml'), 'utf8'))[1];
const chave = crypto.createPrivateKey(fs.readFileSync(ONDE));
const nome = (fim) => `Multi-PicsArt-${versao}-${fim}`;
const ARQUIVOS = {
  'windows-x86_64': nome('Windows-Setup.exe'), 'windows-x86_64-portable': nome('Windows-Portable.zip'),
  'linux-x86_64': nome('Linux.AppImage'),
};
const platforms = {};
for (const [alvo, arquivo] of Object.entries(ARQUIVOS)) {
  const onde = path.join(pasta, arquivo);
  if (!fs.existsSync(onde)) { console.log('sem', arquivo); continue; }
  platforms[alvo] = { url: `${repositorio}/releases/download/v${versao}/${arquivo}`, signature: assinar(chave, fs.readFileSync(onde), arquivo, versao) };
}
// Só os itens das novidades, antes da tabela de downloads: o app mostra texto simples.
const notes = fs.readFileSync(path.join(pasta, 'NOTAS.md'), 'utf8').split('## ⬇️')[0].split('\n').filter((l) => l.startsWith('- ')).map((l) => l.replace(/^- /, '• ').replace(/\*\*|`/g, '')).join('\n');
fs.writeFileSync(path.join(pasta, 'latest.json'), JSON.stringify({ version: versao, notes, pub_date: new Date().toISOString(), platforms }, null, 1) + '\n');
console.log('latest.json com', Object.keys(platforms).join(', '));
