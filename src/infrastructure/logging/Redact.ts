import type { LogFields } from '../../domain/Logger.js';

export const REDACTED = '[redacted]';

const SECRET_KEY = /token|secret|password|authorization|cookie|^caption$|^body$|^headers$/i;

const LOCAL_PATH_KEY = /^(path|paths|localpath|originalpath|envfile|file|files|dir|directory|project|projectpath)$/i;

const URL_WITH_QUERY = /^(https?:\/\/[^?#]+)[?#]/i;

export function redactUrl(value: string): string {
  const withoutQuery = URL_WITH_QUERY.exec(value);
  return withoutQuery?.[1] ?? value;
}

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
