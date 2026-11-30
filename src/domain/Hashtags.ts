/** 30 únicos cada 7 días; `top_media` y `recent_media` gastan plaza aunque el id ya se tuviera. */
export const MAX_UNIQUE_HASHTAGS = 30;

export const MAX_HASHTAG_MEDIA_LIMIT = 50;

/** `top_media` (lo más popular) o `recent_media` (publicado en las últimas 24 h). */
export type HashtagFeed = 'top' | 'recent';

export interface Hashtag {
  id: string;
  /** Sin la almohadilla; solo lo devuelve el nodo del id. */
  name?: string;
}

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
