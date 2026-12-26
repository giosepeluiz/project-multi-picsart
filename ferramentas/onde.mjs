import os from 'node:os';
import path from 'node:path';
/** A chave privada nunca fica no projeto, no Git nem em pasta sincronizada. */
export const ONDE = process.env.MP_CHAVE || path.join(os.homedir(), '.multi-picsart', 'atualizacao.pem');
