import winston from 'winston';
import type { LoggerPort } from '../../domain/Logger.js';
import { redactFields } from './Redact.js';

const logFile = process.env.LOG_FILE ?? '/var/log/ig-gateway.log';

const format = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

export const logger = winston.createLogger({
  level: (process.env.LOG_LEVEL ?? 'info').toLowerCase(),
  format,
  transports: [
    new winston.transports.Console({
      stderrLevels: ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'],
    }),
    new winston.transports.File({ filename: logFile }),
  ],
});

export const appLogger: LoggerPort = {
  debug: (message, fields) => { logger.debug(message, redactFields(fields)); },
  info: (message, fields) => { logger.info(message, redactFields(fields)); },
  warn: (message, fields) => { logger.warn(message, redactFields(fields)); },
  error: (message, fields) => { logger.error(message, redactFields(fields)); },
};
