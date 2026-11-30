import type { Account } from '../../domain/Account.js';
import type { LikeResult, LikeTarget } from '../../domain/Likes.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

/**
 * Da o quita un like (`POST`/`DELETE /{ig-user-id}/likes`) a una pieza o a un
 * comentario. Necesita `instagram_manage_engagement`, que el token de Página del
 * gateway no siempre trae: sin él Meta responde PERMISSION y no hay reintento
 * que lo arregle. No vale en historias ni en cuentas privadas.
 */
export async function setLike(
  request: GraphRequest,
  account: Account,
  target: LikeTarget,
  liked: boolean,
): Promise<LikeResult> {
  const isMedia = 'mediaId' in target;
  const id = isMedia ? target.mediaId : target.commentId;
  const params: Record<string, string> = isMedia ? { media_id: id } : { comment_id: id };
  const response = await request<GraphResponse>(account, `/${account.id}/likes`, params, liked ? 'POST' : 'DELETE');
  return { target: isMedia ? 'media' : 'comment', id, liked, success: response.success !== false };
}
