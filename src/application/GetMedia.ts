import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Pieza por su id con sus campos documentados. Solo lectura. */
export class GetMedia {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId: string, envFile?: string) {
    const id = mediaId.trim();
    if (!id) throw invalidRequestError('media_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.getMedia(account, id);
  }
}
