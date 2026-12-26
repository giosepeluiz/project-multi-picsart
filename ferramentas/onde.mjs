import os from 'node:os';
import path from 'node:path';
/** As chaves privadas nunca ficam no projeto, no Git nem em pasta sincronizada. */
export const ONDE = process.env.MP_CHAVE || path.join(os.homedir(), '.multi-picsart', 'atualizacao.pem');
/** Os dados da chave do APK, no lugar em que `build.gradle.kts` procura. */
export const ANDROID = path.join(os.homedir(), '.multi-picsart', 'android.properties');
