// Lista de componentes (CycloneDX 1.6) a partir do que entra mesmo no programa: node ferramentas/sbom.mjs <alvo> <arquivo>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Código em C e C++ que vai dentro do programa: o Cargo não sabe dele. */
const NATIVOS = [
  { name: 'libjxl', version: '0.13.0', license: 'BSD-3-Clause', repository: 'https://github.com/libjxl/libjxl' },
  { name: 'brotli', version: '1.2.0', license: 'MIT', repository: 'https://github.com/google/brotli' },
  { name: 'highway', version: '1.2.0', license: 'BSD-3-Clause OR Apache-2.0', repository: 'https://github.com/google/highway' },
  { name: 'skcms', version: 'libjxl-0.13.0', license: 'BSD-3-Clause', repository: 'https://skia.googlesource.com/skcms' },
  { name: 'sqlite', version: '3.55.0', license: 'blessing', repository: 'https://sqlite.org' },
];

/** Bibliotecas Rust que entram no programa de um sistema, sem as ferramentas de compilação e de teste. */
export function usados(alvo, projeto = 'src-tauri') {
  const manifesto = path.join(import.meta.dirname, '..', projeto, 'Cargo.toml');
  const d = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--quiet', '--filter-platform', alvo, '--manifest-path', manifesto], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  const nos = new Map(d.resolve.nodes.map((n) => [n.id, n])), vistos = new Set(), fila = [d.resolve.root];
  while (fila.length) {
    const id = fila.pop();
    if (vistos.has(id)) continue;
    vistos.add(id);
    for (const x of nos.get(id).deps) if (x.dep_kinds.some((k) => k.kind === null)) fila.push(x.pkg);
  }
  const todos = d.packages.filter((p) => vistos.has(p.id));
  return { app: todos.find((p) => p.id === d.resolve.root), pacotes: todos.filter((p) => p.id !== d.resolve.root) };
}

export function sbom(alvo, saida) {
  const { app, pacotes } = usados(alvo);
  const peca = (p, type) => ({
    type, 'bom-ref': `pkg:cargo/${p.name}@${p.version}`, name: p.name, version: p.version, purl: `pkg:cargo/${p.name}@${p.version}`,
    ...(p.license && { licenses: [{ expression: p.license.replaceAll('/', ' OR ') }] }), ...(p.repository && { externalReferences: [{ type: 'vcs', url: p.repository }] }),
  });
  const nativos = NATIVOS.map((p) => ({ type: 'library', 'bom-ref': 'nativo:' + p.name, name: p.name, version: p.version, licenses: [{ expression: p.license }], externalReferences: [{ type: 'vcs', url: p.repository }] }));
  const lista = [...pacotes.map((p) => peca(p, 'library')).sort((a, b) => (a.purl < b.purl ? -1 : 1)), ...nativos];
  fs.writeFileSync(saida, JSON.stringify({ bomFormat: 'CycloneDX', specVersion: '1.6', version: 1, metadata: { timestamp: new Date().toISOString(), component: peca(app, 'application') }, components: lista }, null, 1) + '\n');
  return lista;
}
if (process.argv[1] && import.meta.filename === fs.realpathSync(process.argv[1])) console.log(sbom(process.argv[2], process.argv[3]).length, 'componentes');
