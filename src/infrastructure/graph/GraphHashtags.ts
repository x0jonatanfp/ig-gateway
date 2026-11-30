import type { Account } from '../../domain/Account.js';
import { MAX_HASHTAG_MEDIA_LIMIT, MAX_UNIQUE_HASHTAGS, type Hashtag, type HashtagFeed, type HashtagMedia } from '../../domain/Hashtags.js';
import { PublicationError } from '../../domain/PublicationError.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

const HASHTAG_MEDIA_FIELDS = 'id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count';

/**
 * Id de un hashtag por su nombre (`GET /ig_hashtag_search`). `q` va sin la
 * almohadilla. Cada nombre nuevo consume una de las 30 plazas de 7 días.
 */
export async function searchHashtag(request: GraphRequest, account: Account, query: string): Promise<Hashtag> {
  const response = await request<GraphResponse>(account, '/ig_hashtag_search', { user_id: account.id, q: query });
  const id = response.data?.[0]?.id;
  if (typeof id !== 'string') throw new PublicationError(`Instagram returned no hashtag for '${query}'`, { code: 'NOT_FOUND', retryable: false, status: 404 });
  return { id };
}

/** Datos del hashtag (`GET /{ig-hashtag-id}`): id y nombre sin la almohadilla. */
export async function getHashtag(request: GraphRequest, account: Account, hashtagId: string): Promise<Hashtag> {
  const response = await request<GraphResponse>(account, `/${hashtagId}`, { fields: 'id,name' });
  return { id: response.id ?? hashtagId, ...(typeof response.name === 'string' ? { name: response.name } : {}) };
}

/**
 * Piezas públicas de un hashtag: las más populares (`top_media`) o las
 * publicadas en las últimas 24 h (`recent_media`). Meta avisa de que el cursor
 * `after` se repite en cada página, así que se corta cuando una página no trae
 * nada nuevo y no se repiten ids.
 */
export async function listHashtagMedia(
  request: GraphRequest,
  account: Account,
  hashtagId: string,
  feed: HashtagFeed,
  limit = MAX_HASHTAG_MEDIA_LIMIT,
): Promise<readonly HashtagMedia[]> {
  const cap = Math.min(limit, MAX_HASHTAG_MEDIA_LIMIT);
  const edge = feed === 'top' ? 'top_media' : 'recent_media';
  const items: HashtagMedia[] = [];
  const seen = new Set<string>();
  let after = '';
  for (let page = 0; page < 10 && items.length < cap; page += 1) {
    const params: Record<string, string> = { user_id: account.id, fields: HASHTAG_MEDIA_FIELDS, limit: String(cap) };
    if (after) params.after = after;
    const response = await request<GraphResponse>(account, `/${hashtagId}/${edge}`, params);
    let added = 0;
    for (const entry of response.data ?? []) {
      const id = typeof entry.id === 'string' ? entry.id : undefined;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      added += 1;
      items.push({
        id,
        ...(typeof entry.caption === 'string' ? { caption: entry.caption } : {}),
        ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
        ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
        ...(typeof entry.permalink === 'string' ? { permalink: entry.permalink } : {}),
        ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
        ...(typeof entry.like_count === 'number' ? { likeCount: entry.like_count } : {}),
        ...(typeof entry.comments_count === 'number' ? { commentsCount: entry.comments_count } : {}),
      });
    }
    after = response.paging?.cursors?.after ?? '';
    if (!after || added === 0) break;
  }
  return items.slice(0, cap);
}

/**
 * Hashtags que ocupan plaza del límite ahora mismo
 * (`GET /{ig-user-id}/recently_searched_hashtags`): son los consultados en los
 * últimos 7 días. Meta devuelve 25 por página y acepta hasta 30.
 */
export async function listRecentlySearchedHashtags(request: GraphRequest, account: Account, limit = MAX_UNIQUE_HASHTAGS): Promise<readonly Hashtag[]> {
  const response = await request<GraphResponse>(account, `/${account.id}/recently_searched_hashtags`, { limit: String(Math.min(limit, MAX_UNIQUE_HASHTAGS)) });
  return (response.data ?? []).flatMap((entry) => (typeof entry.id === 'string' ? [{ id: entry.id }] : []));
}
