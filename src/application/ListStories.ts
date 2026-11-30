import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Meta solo las guarda 24 h. */
export class ListStories {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, envFile?: string, limit?: number) {
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listStories(account, limit);
  }
}
