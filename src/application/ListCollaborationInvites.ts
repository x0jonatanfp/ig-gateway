import { MAX_COLLABORATION_LIMIT } from '../domain/Collaboration.js';
import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Invitaciones de colaboración pendientes. Solo lectura. */
export class ListCollaborationInvites {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, envFile?: string, limit?: number) {
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > MAX_COLLABORATION_LIMIT)) {
      throw invalidRequestError(`limit must be an integer between 1 and ${MAX_COLLABORATION_LIMIT}`);
    }
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listCollaborationInvites(account, limit);
  }
}
