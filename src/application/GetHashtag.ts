import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

/** Datos de un hashtag por su id (`GET /{ig-hashtag-id}`). Solo lectura. */
export class GetHashtag {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, hashtagId: string, envFile?: string) {
    const id = hashtagId.trim();
    if (!id) throw invalidRequestError('hashtag_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.getHashtag(account, id);
  }
}
