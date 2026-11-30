import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

export class ReplyToComment {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, commentId: string, text: string, envFile?: string) {
    const id = commentId.trim();
    if (!id) throw invalidRequestError('comment_id is required');
    const message = text.trim();
    if (!message) throw invalidRequestError('text is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.replyToComment(account, id, message);
  }
}
