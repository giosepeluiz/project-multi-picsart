// Compila o app Android: o código de imagem em Rust e depois o APK. A pasta do projeto fica limpa.
// Uso: node android/compilar.mjs [tarefas do Gradle]   (sem tarefas: assembleRelease)
// Precisa do Android SDK com NDK, do Rust com os dois alvos Android, do JDK 17 e, para o JPEG XL, de CMake e Ninja no PATH.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { semCaminhos } from '../ferramentas/caminhos.mjs';

const DAQUI = import.meta.dirname, windows = process.platform === 'win32';
const casa = process.env.MP_PASTA_ANDROID || path.join(os.homedir(), '.cargo-target', 'multi-picsart-android');
const sdk = process.env.ANDROID_HOME || path.join(os.homedir(), windows ? 'AppData/Local/Android/Sdk' : 'Android/Sdk');
const ndks = path.join(sdk, 'ndk');
const versao = fs.existsSync(ndks) && fs.readdirSync(ndks).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop();
if (!versao) throw new Error(`NDK não encontrado em ${ndks}`);
const ndk = path.join(ndks, versao), plataforma = { win32: 'windows', darwin: 'darwin' }[process.platform] || 'linux';
const bin = path.join(ndk, `toolchains/llvm/prebuilt/${plataforma}-x86_64/bin`), exe = windows ? '.exe' : '';
const barra = (p) => p.replaceAll('\\', '/');
const rodar = (programa, args, cwd, env) => {
  // O .bat do Gradle só roda pelo cmd, que precisa de aspas nos caminhos com espaço.
  const bat = programa.endsWith('.bat'), q = (a) => (bat ? `"${a}"` : a);
  const r = spawnSync(q(programa), args.map(q), { cwd, env: { ...process.env, ...env }, stdio: 'inherit', shell: bat });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (!process.env.MP_SEM_NATIVO) for (const [alvo, abi] of [['aarch64-linux-android', 'arm64-v8a'], ['x86_64-linux-android', 'x86_64']]) {
  const u = alvo.replaceAll('-', '_'), clang = barra(path.join(bin, 'clang' + exe)), onde = `--target=${alvo}29`;
  rodar('cargo', ['build', '--release', '--target', alvo, ...semCaminhos(alvo, `-Clink-arg=${onde}`)], path.join(DAQUI, 'nativo'), {
    CARGO_TARGET_DIR: casa, ANDROID_NDK: barra(ndk), ANDROID_NDK_ROOT: barra(ndk), ANDROID_NDK_HOME: barra(ndk), CMAKE_GENERATOR: process.env.CMAKE_GENERATOR || 'Ninja',
    [`CC_${u}`]: clang, [`CXX_${u}`]: barra(path.join(bin, 'clang++' + exe)), [`AR_${u}`]: barra(path.join(bin, 'llvm-ar' + exe)),
    [`CFLAGS_${u}`]: onde, [`CXXFLAGS_${u}`]: onde, [`CARGO_TARGET_${u.toUpperCase()}_LINKER`]: clang,
  });
  const destino = path.join(casa, 'jni', abi);
  fs.mkdirSync(destino, { recursive: true });
  fs.copyFileSync(path.join(casa, alvo, 'release/libmultipicsart.so'), path.join(destino, 'libmultipicsart.so'));
}
// O gerador do banco (KSP) não aceita projeto em um disco e saída em outro. Nesse caso o Gradle trabalha numa cópia.
const PARTES = ['android', 'src-tauri/Cargo.toml', 'src-tauri/fabrica.json', 'src-tauri/migracoes', 'src-tauri/pagina.js', 'ui/textos.json', 'ui/estrelas.js', 'ui/blocos.js', 'ui/opcoes.js', 'ui/blocos', 'THIRD-PARTY-LICENSES.md'];
let AQUI = DAQUI;
if (path.parse(DAQUI).root.toLowerCase() !== path.parse(path.resolve(casa)).root.toLowerCase()) {
  const raiz = path.join(casa, 'copia'), fora = /[\\/](nativo|build|\.gradle|\.kotlin)$/;
  const arquivos = (p) => (fs.statSync(p).isDirectory() ? (fora.test(p) ? [] : fs.readdirSync(p).flatMap((n) => arquivos(path.join(p, n)))) : [p]);
  const origem = path.dirname(DAQUI), vai = new Set();
  for (const p of PARTES.flatMap((x) => arquivos(path.join(origem, x)))) {
    const para = path.join(raiz, path.relative(origem, p)), novo = fs.readFileSync(p);
    vai.add(para);
    if (fs.existsSync(para) && fs.readFileSync(para).equals(novo)) continue;
    fs.mkdirSync(path.dirname(para), { recursive: true });
    fs.writeFileSync(para, novo);
  }
  // O que saiu do projeto sai da cópia também.
  if (fs.existsSync(raiz)) {
    for (const p of arquivos(raiz)) if (!vai.has(p)) fs.rmSync(p);
    // Uma pasta de recursos vazia faz o Android perder os recursos da vizinha.
    const recursos = path.join(raiz, 'android/app/src/main/res');
    for (const d of fs.readdirSync(recursos)) if (!fs.readdirSync(path.join(recursos, d)).length) fs.rmdirSync(path.join(recursos, d));
  }
  AQUI = path.join(raiz, 'android');
}
const tarefas = process.argv.slice(2);
rodar(windows ? path.join(AQUI, 'gradlew.bat') : path.join(AQUI, 'gradlew'), ['--project-cache-dir', path.join(casa, 'cache-gradle'), ...(tarefas.length ? tarefas : ['assembleRelease'])], AQUI, { MP_PASTA_ANDROID: barra(casa), ANDROID_HOME: sdk });
// O desenho do banco é gerado na compilação e faz parte do projeto.
if (AQUI !== DAQUI && fs.existsSync(path.join(AQUI, 'app/esquemas'))) fs.cpSync(path.join(AQUI, 'app/esquemas'), path.join(DAQUI, 'app/esquemas'), { recursive: true });
