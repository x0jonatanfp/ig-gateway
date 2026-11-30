import type { Account } from '../../domain/Account.js';
import type { LiveMedia, MediaChild, MediaDetail } from '../../domain/MediaDetail.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

// Campos que Meta documenta para `GET /{ig-media-id}`. `total_*` solo existe en
// el flujo con Facebook Login, que es el único que usa el gateway.
const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,shortcode,timestamp,username,like_count,comments_count,total_like_count,total_comments_count,alt_text,is_comment_enabled';
// En un hijo de carrusel Meta no da permalink, caption ni insights.
const CHILD_FIELDS = 'id,media_type,media_url,thumbnail_url';
const LIVE_FIELDS = 'id,media_type,media_product_type,permalink,timestamp,username';

/** Pieza por su id, con el tipo de producto que decide sus métricas de insights. */
export async function getMedia(request: GraphRequest, account: Account, mediaId: string): Promise<MediaDetail> {
  const response = await request<GraphResponse>(account, `/${mediaId}`, { fields: MEDIA_FIELDS });
  const id = response.id ?? mediaId;
  return {
    id,
    ...(typeof response.media_type === 'string' ? { mediaType: response.media_type } : {}),
    ...(typeof response.media_product_type === 'string' ? { mediaProductType: response.media_product_type } : {}),
    ...(typeof response.permalink === 'string' ? { permalink: response.permalink } : {}),
    ...(typeof response.shortcode === 'string' ? { shortcode: response.shortcode } : {}),
    ...(typeof response.caption === 'string' ? { caption: response.caption } : {}),
    ...(typeof response.media_url === 'string' ? { mediaUrl: response.media_url } : {}),
    ...(typeof response.thumbnail_url === 'string' ? { thumbnailUrl: response.thumbnail_url } : {}),
    ...(typeof response.timestamp === 'string' ? { timestamp: response.timestamp } : {}),
    ...(typeof response.username === 'string' ? { username: response.username } : {}),
    ...(typeof response.like_count === 'number' ? { likeCount: response.like_count } : {}),
    ...(typeof response.comments_count === 'number' ? { commentsCount: response.comments_count } : {}),
    ...(typeof response.total_like_count === 'number' ? { totalLikeCount: response.total_like_count } : {}),
    ...(typeof response.total_comments_count === 'number' ? { totalCommentsCount: response.total_comments_count } : {}),
    ...(typeof response.alt_text === 'string' ? { altText: response.alt_text } : {}),
    ...(typeof response.is_comment_enabled === 'boolean' ? { isCommentEnabled: response.is_comment_enabled } : {}),
  };
}

/**
 * Hijos de un carrusel (`GET /{ig-media-id}/children`). Un carrusel admite como
 * mucho 10 y Meta los devuelve en una sola página.
 */
export async function listMediaChildren(
  request: GraphRequest,
  account: Account,
  mediaId: string,
): Promise<readonly MediaChild[]> {
  const response = await request<GraphResponse>(account, `/${mediaId}/children`, { fields: CHILD_FIELDS });
  return (response.data ?? []).flatMap((entry) => {
    const id = typeof entry.id === 'string' ? entry.id : undefined;
    if (!id) return [];
    return [{
      id,
      ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
      ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
      ...(typeof entry.thumbnail_url === 'string' ? { thumbnailUrl: entry.thumbnail_url } : {}),
    }];
  });
}

/**
 * Directos en emisión (`GET /{ig-user-id}/live_media`). Meta solo devuelve los
 * que están en directo ahora mismo; no hay histórico.
 */
export async function listLiveMedia(
  request: GraphRequest,
  account: Account,
  limit = 25,
): Promise<readonly LiveMedia[]> {
  const response = await request<GraphResponse>(account, `/${account.id}/live_media`, {
    fields: LIVE_FIELDS,
    limit: String(Math.min(limit, 100)),
  });
  return (response.data ?? []).flatMap((entry) => {
    const id = typeof entry.id === 'string' ? entry.id : undefined;
    if (!id) return [];
    return [{
      id,
      ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
      ...(typeof entry.media_product_type === 'string' ? { mediaProductType: entry.media_product_type } : {}),
      ...(typeof entry.permalink === 'string' ? { permalink: entry.permalink } : {}),
      ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
      ...(typeof entry.username === 'string' ? { username: entry.username } : {}),
    }];
  });
}
