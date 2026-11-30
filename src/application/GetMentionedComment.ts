import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

export class GetMentionedComment {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, commentId: string, envFile?: string) {
    const id = commentId.trim();
    if (!id) throw invalidRequestError('comment_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.getMentionedComment(account, id);
  }
}
