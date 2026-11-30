import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

/**
 * Responde a una mención (`POST /{ig-user-id}/mentions`). Con `commentId` la
 * respuesta va dentro del comentario; sin él, comenta la pieza mencionada.
 */
export class ReplyToMention {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId: string, message: string, commentId?: string, envFile?: string) {
    const media = mediaId.trim();
    if (!media) throw invalidRequestError('media_id is required');
    const text = message.trim();
    if (!text) throw invalidRequestError('text is required');
    const comment = commentId?.trim();
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.replyToMention(account, media, text, comment ? comment : undefined);
  }
}
