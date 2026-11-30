/**
 * Meta limita las búsquedas de hashtags a 30 únicos cada 7 días por cuenta, y
 * cada `top_media` o `recent_media` cuenta como una consulta aunque el id ya se
 * tuviera. `recently_searched_hashtags` dice cuántos ocupan plaza ahora mismo.
 */
export const MAX_UNIQUE_HASHTAGS = 30;

/** Tope de piezas por página de `top_media`/`recent_media` según Meta. */
export const MAX_HASHTAG_MEDIA_LIMIT = 50;

/** `top_media` (lo más popular) o `recent_media` (publicado en las últimas 24 h). */
export type HashtagFeed = 'top' | 'recent';

/** Nodo de un hashtag: los ids son estáticos y globales. */
export interface Hashtag {
  id: string;
  /** Nombre sin la almohadilla; solo lo devuelve `GET /{ig-hashtag-id}`. */
  name?: string;
}

/** Pieza pública devuelta por `top_media` o `recent_media`. */
export interface HashtagMedia {
  id: string;
  caption?: string;
  mediaType?: string;
  mediaUrl?: string;
  permalink?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}
