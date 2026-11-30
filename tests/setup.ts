import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Sin esto los avisos van al log de producción y ensucian un registro que se usa como evidencia.
process.env.LOG_FILE ??= join(tmpdir(), 'ig-gateway-tests.log');
