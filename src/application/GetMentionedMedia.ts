import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

/** Pieza en la que mencionan a la cuenta en el caption (`mentioned_media`). Solo lectura. */
export class GetMentionedMedia {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId: string, envFile?: string) {
    const id = mediaId.trim();
    if (!id) throw invalidRequestError('media_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.getMentionedMedia(account, id);
  }
}
