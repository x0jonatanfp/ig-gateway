import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Hijos de un carrusel (máximo 10). Solo lectura. */
export class ListMediaChildren {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId: string, envFile?: string) {
    const id = mediaId.trim();
    if (!id) throw invalidRequestError('media_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listMediaChildren(account, id);
  }
}
