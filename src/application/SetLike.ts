import { likeTarget } from '../domain/Likes.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/**
 * Da o quita un like a una pieza o a un comentario. Es una escritura en la
 * cuenta real: necesita `instagram_manage_engagement`, y en un comentario se
 * ve al instante en la app.
 */
export class SetLike {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId?: string, commentId?: string, liked = true, envFile?: string) {
    const target = likeTarget(mediaId, commentId);
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.setLike(account, target, liked);
  }
}
