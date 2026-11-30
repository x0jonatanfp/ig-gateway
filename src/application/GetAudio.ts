import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Metadatos de un audio por su id. Solo lectura: no adjunta nada a ninguna pieza. */
export class GetAudio {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, audioId: string, envFile?: string) {
    const id = audioId.trim();
    if (!id) throw invalidRequestError('audio_id is required');
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.getAudio(account, id);
  }
}
