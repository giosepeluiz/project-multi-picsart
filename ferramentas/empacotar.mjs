// Monta releases/vX.Y.Z e releases/android-vX.Y.Z com tudo o que vai para a página de downloads: node ferramentas/empacotar.mjs [arquivo do Linux]
// Compila o app, o instalador e o APK para entrega. Não publica nada e não mexe em versões já montadas.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { comCaminho, semCaminhos, semCaminhosEmC } from './caminhos.mjs';
import { ANDROID, ONDE } from './onde.mjs';
import { sbom } from './sbom.mjs';

const raiz = path.join(import.meta.dirname, '..'), em = (...p) => path.join(raiz, ...p), linux = process.argv[2];
const versao = /^version = "(.+)"$/m.exec(fs.readFileSync(em('src-tauri/Cargo.toml'), 'utf8'))[1];
const pasta = em('releases', 'v' + versao), movel = em('releases', 'android-v' + versao), nome = (fim) => path.join(pasta, `Multi-PicsArt-${versao}-${fim}`);
const alvo = process.env.CARGO_TARGET_DIR;
if (process.platform !== 'win32' || !alvo) throw Error('rode no Windows, com CARGO_TARGET_DIR fora da pasta sincronizada');
for (const p of [pasta, movel]) if (fs.existsSync(p)) throw Error(p + ' já existe');
if (linux && !fs.existsSync(linux)) throw Error('não achei ' + linux);
const rodar = (cmd, args, extra = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...extra });
// Nada do que vai para a internet pode levar o nome de usuário deste computador.
const limpo = (f) => {
  const achei = comCaminho(f);
  if (achei.length) throw Error(`caminho pessoal em ${f}: ${achei.slice(0, 5).join(' | ')}`);
};
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// O que o app mostra no Sobre e nas novidades precisa existir antes de compilar.
const mudancas = fs.readFileSync(em('CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n').split(/^(?=## )/m).find((s) => s.startsWith(`## ${versao}`));
if (!mudancas) throw Error('sem novidades da versão no CHANGELOG.md');
for (const n of [`NOTAS-${versao}.md`, `NOTAS-android-${versao}.md`]) if (!fs.existsSync(em('docs/publicar', n))) throw Error(`falta docs/publicar/${n}`);

const env = { ...process.env, ...semCaminhosEmC(), MP_PUBLICADA: '1' };
delete env.MP_TESTE;
const cargo = ['build', '--release', '--locked', ...semCaminhos('x86_64-pc-windows-msvc')];
const app = path.join(alvo, 'entrega'), exe = path.join(app, 'release', 'multi-picsart.exe');
rodar('cargo', cargo, { cwd: em('src-tauri'), env: { ...env, CARGO_TARGET_DIR: app } });
limpo(exe);

fs.mkdirSync(em('installer/payload'), { recursive: true });
fs.copyFileSync(exe, em('installer/payload/multi-picsart.exe'));
fs.writeFileSync(em('installer/payload/multi-picsart.exe.sha256'), sha(exe));
for (const f of ['LICENSE', 'THIRD-PARTY-LICENSES.md']) fs.copyFileSync(em(f), em('installer/payload', f));
rodar('cargo', cargo, { cwd: em('installer'), env: { ...env, CARGO_TARGET_DIR: app } });

fs.mkdirSync(pasta, { recursive: true });
fs.copyFileSync(path.join(app, 'release', 'multi-picsart-installer.exe'), nome('Windows-Setup.exe'));
limpo(nome('Windows-Setup.exe'));

const portatil = path.join(app, 'portatil-' + versao), dentro = path.join(portatil, 'Multi PicsArt');
fs.rmSync(portatil, { recursive: true, force: true });
fs.mkdirSync(path.join(dentro, 'dados'), { recursive: true });
fs.copyFileSync(exe, path.join(dentro, 'Multi PicsArt.exe'));
fs.copyFileSync(em('LICENSE'), path.join(dentro, 'LICENSE.txt'));
for (const f of ['PRIVACY.md', 'THIRD-PARTY-LICENSES.md']) fs.copyFileSync(em(f), path.join(dentro, f));
fs.writeFileSync(path.join(dentro, 'LEIA-ME.txt'), fs.readFileSync(em('ferramentas/modelos/LEIA-ME.txt'), 'utf8').replace('{versao}', versao));
fs.writeFileSync(path.join(dentro, 'dados', 'LEIA-ME.txt'), 'Esta pasta guarda as suas contas, perfis, prompts e preferências. Não compartilhe.\r\n');
// O tar do Windows grava os nomes com barra normal, que todo programa entende.
rodar(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', nome('Windows-Portable.zip'), '-C', portatil, 'Multi PicsArt']);

if (linux) fs.copyFileSync(linux, nome('Linux.AppImage'));
fs.copyFileSync(em('docs/publicar', `NOTAS-${versao}.md`), path.join(pasta, 'NOTAS.md'));
sbom('x86_64-pc-windows-msvc', nome('Windows-SBOM.cdx.json'));
if (linux) sbom('x86_64-unknown-linux-gnu', nome('Linux-SBOM.cdx.json'));
if (fs.existsSync(ONDE)) rodar(process.execPath, [em('ferramentas/lista.mjs'), versao]);
else console.log('sem a chave das atualizações: latest.json não foi feito');

// O APK. Sem a chave própria ele sai com a chave de teste, que serve para experimentar, não para publicar.
const doAndroid = process.env.MP_PASTA_ANDROID || path.join(os.homedir(), '.cargo-target', 'multi-picsart-android');
rodar(process.execPath, [em('android/compilar.mjs')], { env });
fs.mkdirSync(movel, { recursive: true });
fs.copyFileSync(path.join(doAndroid, 'gradle/app/outputs/apk/release/app-release.apk'), path.join(movel, `Multi-PicsArt-${versao}-Android.apk`));
fs.copyFileSync(em('docs/publicar', `NOTAS-android-${versao}.md`), path.join(movel, 'NOTAS.md'));
if (!fs.existsSync(ANDROID)) console.log('ATENÇÃO: APK com a chave de teste. Não publique este arquivo.');

for (const a of ['arm64-v8a', 'x86_64']) limpo(path.join(doAndroid, 'jni', a, 'libmultipicsart.so'));

const passos = fs.readFileSync(em('ferramentas/modelos/PUBLICAR.md'), 'utf8').replaceAll('{versao}', versao);
for (const p of [pasta, movel]) {
  fs.writeFileSync(path.join(p, 'PUBLICAR.md'), passos);
  const arquivos = fs.readdirSync(p).filter((f) => f.startsWith('Multi-PicsArt-') || f === 'latest.json').sort();
  fs.writeFileSync(path.join(p, 'checksums.sha256'), arquivos.map((f) => `${sha(path.join(p, f))} *${f}\n`).join(''));
  for (const f of arquivos) console.log((fs.statSync(path.join(p, f)).size / 1048576).toFixed(1).padStart(7), 'MB', f);
}
