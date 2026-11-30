import { fileURLToPath } from 'node:url';

/** Subir dos niveles deja `<install>/.env` tanto en dist como en src: sin rutas absolutas escritas a mano. */
export function installEnvFile(moduleUrl: string): string {
  return fileURLToPath(new URL('../../.env', moduleUrl));
}
