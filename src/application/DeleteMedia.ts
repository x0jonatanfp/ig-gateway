import type { AccountResolverPort, InstagramGatewayPort, PublicationLogPort } from '../domain/ports.js';
import { invalidRequestError } from '../domain/PublicationError.js';

/**
 * Borra una pieza publicada. No hay vuelta atrás: se valida la entrada antes
 * de resolver la cuenta y cada borrado queda como evento propio en el registro.
 */
export class DeleteMedia {
  constructor(
    private readonly gateway: InstagramGatewayPort,
    private readonly resolver: AccountResolverPort,
    private readonly log: PublicationLogPort,
  ) {}

  async execute(projectPath: string, mediaId: string, envFile?: string) {
    const id = mediaId.trim();
    if (!id) throw invalidRequestError('media_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    const deleted = await this.gateway.deleteMedia(account, id);
    await this.log.appendEvent({ event: 'media_deleted', mediaId: deleted.id });
    return deleted;
  }
}
