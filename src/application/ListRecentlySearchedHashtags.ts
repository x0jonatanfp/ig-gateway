import { MAX_UNIQUE_HASHTAGS } from '../domain/Hashtags.js';
import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Es la forma de saber si queda hueco antes de buscar otro. */
export class ListRecentlySearchedHashtags {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, envFile?: string, limit?: number) {
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > MAX_UNIQUE_HASHTAGS)) {
      throw invalidRequestError(`limit must be an integer between 1 and ${MAX_UNIQUE_HASHTAGS}`);
    }
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listRecentlySearchedHashtags(account, limit);
  }
}
