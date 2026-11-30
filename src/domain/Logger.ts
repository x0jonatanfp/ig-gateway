/** Campos estructurados de una línea de log: JSON en winston, nunca interpolados. */
export type LogFields = Record<string, unknown>;

/** Los casos de uso registran sin depender de winston; el adaptador real (`appLogger`) redacta. */
export interface LoggerPort {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

/** Sin salida: el caso de uso se comporta igual cuando nadie le inyecta logger. */
export const silentLogger: LoggerPort = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
