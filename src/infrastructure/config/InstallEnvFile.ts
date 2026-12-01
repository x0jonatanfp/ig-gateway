import { fileURLToPath } from 'node:url';

export function installEnvFile(moduleUrl: string): string {
  return fileURLToPath(new URL('../../.env', moduleUrl));
}
