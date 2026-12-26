// Assinatura das atualizações, no formato que o atualizador do Tauri confere (minisign, Ed25519 com BLAKE2b).
import crypto from 'node:crypto';

const b64 = (x) => Buffer.from(x).toString('base64');
/** A chave pública crua e o número dela, tirado do próprio conteúdo. */
const publica = (privada) => {
  const crua = crypto.createPublicKey(privada).export({ type: 'spki', format: 'der' }).subarray(-32);
  return { crua, id: crypto.createHash('sha256').update(crua).digest().subarray(0, 8) };
};

export const novaChave = () => crypto.generateKeyPairSync('ed25519').privateKey;

/** O texto que vai em `src-tauri/atualizacao.pub`. */
export const textoDaPublica = (privada) => {
  const { crua, id } = publica(privada);
  return b64(`untrusted comment: Multi PicsArt\n${b64(Buffer.concat([Buffer.from('Ed'), id, crua]))}\n`);
};

/** Assina um arquivo junto com a versão: sem ela, daria para servir uma versão antiga como se fosse nova. */
export const assinar = (privada, bytes, arquivo, versao) => {
  const { id } = publica(privada);
  const s = crypto.sign(null, crypto.createHash('blake2b512').update(bytes).digest(), privada);
  const comentario = `timestamp:${Math.floor(Date.now() / 1000)}\tfile:${arquivo}\tversion:${versao}`;
  const geral = crypto.sign(null, Buffer.concat([s, Buffer.from(comentario)]), privada);
  return b64(`untrusted comment: Multi PicsArt\n${b64(Buffer.concat([Buffer.from('ED'), id, s]))}\ntrusted comment: ${comentario}\n${b64(geral)}\n`);
};
