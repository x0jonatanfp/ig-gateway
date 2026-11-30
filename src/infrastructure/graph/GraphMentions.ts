import type { Account } from '../../domain/Account.js';
import type { MentionedComment, MentionedMedia } from '../../domain/Mentions.js';
import { PublicationError } from '../../domain/PublicationError.js';
import type { Comment, InstagramMediaItem } from '../../domain/ports.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

/** Meta devuelve 50 por página; el tope propio evita páginas sin fin. */
const TAGS_PAGE = 50;
const TAGS_CAP = 100;
const TAGS_FIELDS = 'id,permalink,caption,media_type,timestamp,username';
const MENTIONED_MEDIA_FIELDS = 'caption,comments_count,id,like_count,media_type,media_url,timestamp,username';
const MENTIONED_COMMENT_FIELDS = 'id,text,timestamp,like_count,media{id}';

/** Este borde no manda `paging.next`, solo el cursor `after`: paginar por `next` devolvería una página. */
export async function listTags(request: GraphRequest, account: Account, limit = TAGS_PAGE): Promise<readonly InstagramMediaItem[]> {
  const cap = Math.min(limit, TAGS_CAP);
  const items: InstagramMediaItem[] = [];
  let after = '';
  for (let page = 0; page < 10 && items.length < cap; page += 1) {
    const params: Record<string, string> = { fields: TAGS_FIELDS, limit: String(Math.min(cap, TAGS_PAGE)) };
    if (after) params.after = after;
    const response = await request<GraphResponse>(account, `/${account.id}/tags`, params);
    for (const entry of response.data ?? []) {
      const id = typeof entry.id === 'string' ? entry.id : undefined;
      const permalink = typeof entry.permalink === 'string' ? entry.permalink : undefined;
      if (!id || !permalink) continue;
      items.push({
        id,
        permalink,
        caption: typeof entry.caption === 'string' ? entry.caption : '',
        ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
        ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
        ...(typeof entry.username === 'string' ? { username: entry.username } : {}),
      });
    }
    after = response.paging?.cursors?.after ?? '';
    if (!after) break;
  }
  return items.slice(0, cap);
}

export async function getMentionedMedia(request: GraphRequest, account: Account, mediaId: string): Promise<MentionedMedia> {
  const response = await request<GraphResponse>(account, `/${account.id}`, { fields: `mentioned_media.media_id(${mediaId}){${MENTIONED_MEDIA_FIELDS}}` });
  const target = response.mentioned_media;
  if (!target) throw new PublicationError(`Instagram returned no mentioned media for ${mediaId}`, { code: 'NOT_FOUND', retryable: false, status: 404 });
  const likeCount = count(target.like_count);
  const commentsCount = count(target.comments_count);
  return {
    id: typeof target.id === 'string' ? target.id : mediaId,
    caption: typeof target.caption === 'string' ? target.caption : '',
    ...(typeof target.media_type === 'string' ? { mediaType: target.media_type } : {}),
    ...(typeof target.media_url === 'string' ? { mediaUrl: target.media_url } : {}),
    ...(typeof target.username === 'string' ? { username: target.username } : {}),
    ...(typeof target.timestamp === 'string' ? { timestamp: target.timestamp } : {}),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(commentsCount === undefined ? {} : { commentsCount }),
  };
}

export async function getMentionedComment(request: GraphRequest, account: Account, commentId: string): Promise<MentionedComment> {
  const response = await request<GraphResponse>(account, `/${account.id}`, { fields: `mentioned_comment.comment_id(${commentId}){${MENTIONED_COMMENT_FIELDS}}` });
  const target = response.mentioned_comment;
  if (!target) throw new PublicationError(`Instagram returned no mentioned comment for ${commentId}`, { code: 'NOT_FOUND', retryable: false, status: 404 });
  const media = target.media;
  const mediaId = typeof media === 'string'
    ? media
    : typeof (media as { id?: unknown } | undefined)?.id === 'string' ? (media as { id: string }).id : undefined;
  const likeCount = count(target.like_count);
  return {
    id: typeof target.id === 'string' ? target.id : commentId,
    text: typeof target.text === 'string' ? target.text : '',
    ...(typeof target.timestamp === 'string' ? { timestamp: target.timestamp } : {}),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(mediaId === undefined ? {} : { mediaId }),
  };
}

/** Meta no admite menciones en historias ni comentar piezas en las que solo te han etiquetado. */
export async function replyToMention(request: GraphRequest, account: Account, mediaId: string, message: string, commentId?: string): Promise<Comment> {
  const params: Record<string, string> = { media_id: mediaId, message };
  if (commentId !== undefined) params.comment_id = commentId;
  const response = await request<GraphResponse>(account, `/${account.id}/mentions`, params, 'POST');
  return { id: response.id ?? mediaId, text: message, username: '', createdAt: new Date().toISOString() };
}

/** `like_count` y `comments_count` llegan como número o como texto según el borde. */
function count(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}
