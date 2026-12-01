import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import winston from 'winston';

const dir = mkdtempSync(join(tmpdir(), 'ig-gateway-log-'));
const logFile = join(dir, 'ig-gateway.log');
process.env.LOG_FILE = logFile;

const { logger } = await import('../src/infrastructure/logging/Logger.js');

describe('Logger', () => {
  it('writes app and error to the same file, in JSON', async () => {
    const consoleTransport = logger.transports.find((transport) => transport instanceof winston.transports.Console);
    expect(consoleTransport?.stderrLevels).toMatchObject({ error: true, warn: true, info: true });

    logger.info('[test] línea de info');
    logger.error('[test] línea de error');
    await new Promise<void>((resolve) => logger.end(resolve));

    const lines = readFileSync(logFile, 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(2);

    const [info, error] = lines.map((line) => JSON.parse(line));
    expect(info).toMatchObject({ level: 'info', message: '[test] línea de info' });
    expect(error).toMatchObject({ level: 'error', message: '[test] línea de error' });
    expect(typeof info.timestamp).toBe('string');
  });
});
