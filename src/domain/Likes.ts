import { invalidRequestError } from './PublicationError.js';

/**
 * Un like va a una pieza o a un comentario, nunca a los dos a la vez: Meta
 * rechaza la llamada con ambos y no dice cuál gana.
 */
export type LikeTarget = { mediaId: string } | { commentId: string };

/** Resultado de dar o quitar un like (`POST`/`DELETE /{ig-user-id}/likes`). */
export interface LikeResult {
  target: 'media' | 'comment';
  id: string;
  liked: boolean;
  success: boolean;
}

/** Valida que llegue exactamente un destino y devuelve el que se usará. */
export function likeTarget(mediaId?: string, commentId?: string): LikeTarget {
  const media = mediaId?.trim() ?? '';
  const comment = commentId?.trim() ?? '';
  if (media !== '' && comment !== '') {
    throw invalidRequestError('media_id and comment_id are exclusive: pass only one of them');
  }
  if (media === '' && comment === '') throw invalidRequestError('media_id or comment_id is required');
  return media === '' ? { commentId: comment } : { mediaId: media };
}
