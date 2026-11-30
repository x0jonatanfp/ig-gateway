import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Historias activas de la cuenta (Meta solo las guarda 24 h). Solo lectura. */
export class ListStories {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, envFile?: string, limit?: number) {
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listStories(account, limit);
  }
}
