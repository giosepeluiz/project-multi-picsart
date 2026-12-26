import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** O Rust grava no programa o caminho de cada arquivo que compilou, com o nome de usuário do computador. Aqui ele vira um nome neutro. */
export const semCaminhos = (alvo, ...mais) => {
  const trocas = [[os.homedir(), '~'], [process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'cargo'], [path.join(import.meta.dirname, '..'), 'multi-picsart']];
  // Pela configuração, e não por RUSTFLAGS, que apagaria as opções de `.cargo/config.toml`. A última troca que serve é a que vale.
  return ['--config', `target.${alvo}.rustflags=[${[...trocas.map(([de, para]) => `--remap-path-prefix=${de}=${para}`), ...mais].map((f) => `'${f}'`).join(', ')}]`];
};

/** O mesmo para as bibliotecas em C e C++ no Windows: o compilador da Microsoft corta o começo do caminho. */
export const semCaminhosEmC = () => {
  const corte = `/d1trimfile:${path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'registry', 'src')}\\`;
  return { CFLAGS_x86_64_pc_windows_msvc: corte, CXXFLAGS_x86_64_pc_windows_msvc: corte };
};

/** Onde o nome da pasta pessoal ainda aparece dentro de um arquivo pronto. */
export const comCaminho = (arquivo) => {
  const b = fs.readFileSync(arquivo), eu = path.basename(os.homedir()).toLowerCase(), achei = new Set();
  for (const t of [b.toString('latin1'), b.toString('utf16le'), b.subarray(1).toString('utf16le')])
    for (const m of t.matchAll(/(?:users|home)[\\/]+([\w.-]+)[\\/][\w\\/. -]{0,80}/gi)) if (m[1].toLowerCase() === eu) achei.add(m[0]);
  return [...achei];
};
