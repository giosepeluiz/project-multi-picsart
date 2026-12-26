// Refaz o THIRD-PARTY-LICENSES.md a partir do que entra em cada programa: node ferramentas/licencas.mjs
// Os textos em C e C++ são escritos à mão e ficam como estão. A parte do Android precisa do que o CONTRIBUTING.md pede.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { usados } from './sbom.mjs';

const arquivo = path.join(import.meta.dirname, '../THIRD-PARTY-LICENSES.md'), MARCA = '## Bibliotecas em C e C++';
const antes = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
const daMao = antes.slice(antes.indexOf(MARCA)).split('\n## Bibliotecas Rust com licença MIT')[0];
if (!daMao.startsWith(MARCA)) throw Error('não achei a parte de C e C++');

const pacotes = new Map();
for (const alvo of ['x86_64-pc-windows-msvc', 'x86_64-unknown-linux-gnu', 'aarch64-apple-darwin']) for (const p of usados(alvo).pacotes) pacotes.set(p.name + '@' + p.version, p);
for (const p of usados('aarch64-linux-android', 'android/nativo').pacotes) pacotes.set(p.name + '@' + p.version, p);
const lista = [...pacotes.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const limpo = (t) => t.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
const semEspaco = (t) => t.replace(/\s+/g, ' ').toLowerCase();
const direitos = [], textos = new Map(), semTexto = [];
let mit = '';
for (const p of lista) {
  const dir = path.dirname(p.manifest_path), nome = `${p.name} ${p.version}`;
  const arquivos = fs.readdirSync(dir).filter((x) => /^(licen[sc]e|copying|copyright|notice|unlicense)/i.test(x) && fs.statSync(path.join(dir, x)).isFile());
  const lidos = arquivos.map((x) => limpo(fs.readFileSync(path.join(dir, x), 'utf8')));
  // Quando a biblioteca deixa escolher, vale a MIT: o texto é um só e muda apenas a linha de direitos.
  const m = lidos.find((t) => semEspaco(t).includes('permission is hereby granted, free of charge, to any person obtaining') && t.length < 1600);
  if (m && /MIT/.test(p.license) && !/ AND /.test(p.license)) {
    const linhas = m.split('\n').filter((l) => /^\s*(copyright|\(c\)|©)/i.test(l)).map((l) => l.trim());
    direitos.push(`${nome}: ${linhas.join('; ') || (p.authors.join(', ') || 'autores do projeto')}`);
    mit ||= m.slice(m.search(/Permission is hereby granted/i));
  } else if (lidos.length) {
    for (const t of lidos) { const k = semEspaco(t); if (!textos.has(k)) textos.set(k, { t, de: [] }); textos.get(k).de.push(nome); }
  } else semTexto.push(`${nome}: ${p.license}, © ${p.authors.join(', ') || 'autores do projeto'}${p.repository ? `, ${p.repository}` : ''}`);
}

// As bibliotecas do Android, com a licença que cada uma declara no próprio pacote.
const guardadas = path.join(process.env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'), 'caches/modules-2/files-2.1');
const arvore = execFileSync(process.execPath, [path.join(import.meta.dirname, '../android/compilar.mjs'), '-q', ':app:dependencies', '--configuration', 'releaseRuntimeClasspath'], { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, MP_SEM_NATIVO: '1' } });
const doAndroid = new Set([...arvore.matchAll(/--- ([\w.-]+:[\w.-]+):(?:[\w.+-]+ -> )?([\w.+-]+)/g)].map(([, nome, versao]) => nome + ':' + versao));
const licencaDe = (id) => {
  const [grupo, nome, versao] = id.split(':'), dir = path.join(guardadas, grupo, nome, versao);
  const pom = fs.existsSync(dir) && fs.readdirSync(dir).flatMap((h) => fs.readdirSync(path.join(dir, h)).map((f) => path.join(dir, h, f))).find((f) => f.endsWith('.pom'));
  if (!pom) return null;
  const x = fs.readFileSync(pom, 'utf8'), l = /<licenses>[\s\S]*?<name>([^<]+)<\/name>/.exec(x)?.[1].trim();
  if (l) return /apache/i.test(l) ? 'Apache-2.0' : l;
  const pai = /<parent>([\s\S]*?)<\/parent>/.exec(x)?.[1], de = (k) => new RegExp(`<${k}>([^<]+)<`).exec(pai)?.[1].trim();
  return pai ? licencaDe([de('groupId'), de('artifactId'), de('version')].join(':')) : null;
};
const android = [...doAndroid].sort().map((id) => [id, licencaDe(id)]).filter(([, l], i, t) => { if (!l) console.log('sem licença declarada:', t[i][0]); return true; });
if (android.length < 20) throw Error('a lista do Android veio vazia');
const apache = [...textos.values()].find(({ t }) => /Apache License/.test(t) && /END OF TERMS AND CONDITIONS/.test(t));
if (!apache) throw Error('sem o texto da licença Apache');

const cerca = (t) => '```text\n' + t + '\n```\n';
fs.writeFileSync(arquivo, `# Licenças de terceiros

Fonte Urbanist: SIL OFL 1.1 (\`ui/fontes/LICENCA-URBANIST.txt\`). Ícones de contato: Lucide, ISC, © Lucide Contributors. WebView2: Microsoft.

Este arquivo é feito por \`node ferramentas/licencas.mjs\` e cobre os programas de Windows, Linux, Mac e Android. Nem toda biblioteca está em todos eles.

| Biblioteca Rust | Versão | Licença |
|---|---|---|
${lista.map((p) => `| ${p.name} | ${p.version} | ${p.license.replaceAll('/', ' OR ').replace(/\s+/g, ' ')} |`).join('\n')}

${daMao.trim()}

## Bibliotecas Rust com licença MIT

${cerca(direitos.join('\n') + '\n\n' + mit)}
## Outras licenças das bibliotecas Rust

${[...textos.values()].map(({ t, de }) => `### ${de.join(', ')}\n\n${cerca(t.replaceAll('```', "'''"))}`).join('\n')}
## Bibliotecas do app Android

Kotlin e JetBrains: © JetBrains s.r.o. AndroidX: © The Android Open Source Project. ZXing: © ZXing authors. Guava e AutoValue: © Google. O texto da Apache-2.0 está em "Outras licenças", acima.

| Biblioteca | Versão | Licença |
|---|---|---|
${android.map(([id, l]) => `| ${id.replace(/:[^:]+$/, '')} | ${id.split(':')[2]} | ${l || 'não declarada'} |`).join('\n')}

## Bibliotecas Rust sem arquivo de licença no pacote

${cerca(semTexto.join('\n'))}`);
console.log(lista.length, 'bibliotecas;', direitos.length, 'MIT;', textos.size, 'outros textos;', semTexto.length, 'sem arquivo;', android.length, 'do Android;', (fs.statSync(arquivo).size / 1024 | 0) + ' KB');
