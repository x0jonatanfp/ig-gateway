import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/**
 * Acepta o rechaza una invitación de colaboración. Rechazar quita a la cuenta de
 * la pieza de otra persona: la elección se pide explícita (`accept`) y no se
 * deduce del silencio.
 */
export class RespondToCollaborationInvite {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId: string, accept: boolean, envFile?: string) {
    const id = mediaId.trim();
    if (!id) throw invalidRequestError('media_id is required');
    if (typeof accept !== 'boolean') throw invalidRequestError('accept must be true or false');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.respondToCollaborationInvite(account, id, accept);
  }
}
