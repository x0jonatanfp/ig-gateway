import type { LogFields } from '../../domain/Logger.js';

export const REDACTED = '[redacted]';

/** `message` se deja pasar porque es el motivo del fallo; el resto de credenciales y cuerpos no. */
const SECRET_KEY = /token|secret|password|authorization|cookie|^caption$|^body$|^headers$/i;

/** Las rutas de la máquina no aportan al diagnóstico y quedan en logs que se comparten. */
const LOCAL_PATH_KEY = /^(path|paths|localpath|originalpath|envfile|file|files|dir|directory|project|projectpath)$/i;

/** URL con query o fragmento: los enlaces firmados de Meta caducan y llevan credenciales. */
const URL_WITH_QUERY = /^(https?:\/\/[^?#]+)[?#]/i;

export function redactUrl(value: string): string {
  const withoutQuery = URL_WITH_QUERY.exec(value);
  return withoutQuery?.[1] ?? value;
}

/** Se aplica en `appLogger`: cualquier línea pasa por aquí aunque quien la escriba se olvide. */
export function redactFields(fields: LogFields = {}): LogFields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => {
      if (SECRET_KEY.test(key) || LOCAL_PATH_KEY.test(key)) return [key, REDACTED];
      if (typeof value === 'string') return [key, redactUrl(value)];
      if (Array.isArray(value)) {
        return [key, value.map((item) => (typeof item === 'string' ? redactUrl(item) : item))];
      }
      return [key, value];
    }),
  );
}
