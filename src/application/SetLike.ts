import { likeTarget } from '../domain/Likes.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

export class SetLike {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId?: string, commentId?: string, liked = true, envFile?: string) {
    const target = likeTarget(mediaId, commentId);
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.setLike(account, target, liked);
  }
}
