import { MAX_HASHTAG_MEDIA_LIMIT, type HashtagFeed } from '../domain/Hashtags.js';
import { invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Piezas públicas de un hashtag: las más populares (`top`) o las de las últimas 24 h (`recent`). */
export class ListHashtagMedia {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, hashtagId: string, feed: HashtagFeed, envFile?: string, limit?: number) {
    const id = hashtagId.trim();
    if (!id) throw invalidRequestError('hashtag_id is required');
    if (feed !== 'top' && feed !== 'recent') throw invalidRequestError('feed must be top or recent');
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > MAX_HASHTAG_MEDIA_LIMIT)) {
      throw invalidRequestError(`limit must be an integer between 1 and ${MAX_HASHTAG_MEDIA_LIMIT}`);
    }
    const account = await this.resolver.resolve(projectPath, envFile);
    return this.gateway.listHashtagMedia(account, id, feed, limit);
  }
}
