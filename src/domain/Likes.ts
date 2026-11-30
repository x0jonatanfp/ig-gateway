import { invalidRequestError } from './PublicationError.js';

/** Meta rechaza la llamada con pieza y comentario a la vez, y no dice cuál gana. */
export type LikeTarget = { mediaId: string } | { commentId: string };

export interface LikeResult {
  target: 'media' | 'comment';
  id: string;
  liked: boolean;
  success: boolean;
}

export function likeTarget(mediaId?: string, commentId?: string): LikeTarget {
  const media = mediaId?.trim() ?? '';
  const comment = commentId?.trim() ?? '';
  if (media !== '' && comment !== '') {
    throw invalidRequestError('media_id and comment_id are exclusive: pass only one of them');
  }
  if (media === '' && comment === '') throw invalidRequestError('media_id or comment_id is required');
  return media === '' ? { commentId: comment } : { mediaId: media };
}
