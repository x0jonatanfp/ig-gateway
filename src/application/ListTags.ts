import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

const MAX_LIMIT = 100;

/** Piezas de otras cuentas en las que han etiquetado a esta (`/tags`). Solo lectura. */
export class ListTags {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, envFile?: string, limit?: number) {
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT)) {
      throw invalidRequestError(`limit must be an integer between 1 and ${MAX_LIMIT}`);
    }
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listTags(account, limit);
  }
}
