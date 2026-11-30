/**
 * Pieza por su id (`GET /{ig-media-id}`) con los campos documentados. Los
 * counts `total_*` existen solo en el flujo con Facebook Login.
 */
export interface MediaDetail {
  id: string;
  /** IMAGE, VIDEO, CAROUSEL_ALBUM… */
  mediaType?: string;
  /** AD, FEED, REELS o STORY: es lo que decide qué métricas de insights valen. */
  mediaProductType?: string;
  permalink?: string;
  shortcode?: string;
  caption?: string;
  /** URL del CDN de Meta: caduca. */
  mediaUrl?: string;
  thumbnailUrl?: string;
  timestamp?: string;
  /** Cuenta que publicó la pieza. */
  username?: string;
  likeCount?: number;
  commentsCount?: number;
  totalLikeCount?: number;
  totalCommentsCount?: number;
  altText?: string;
  isCommentEnabled?: boolean;
}

/** Hijo de un carrusel (`GET /{ig-media-id}/children`); en hijos no hay permalink ni insights. */
export interface MediaChild {
  id: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

/**
 * Directo en emisión (`GET /{ig-user-id}/live_media`). Meta solo devuelve los
 * que están en directo en ese momento: al terminar, la lista queda vacía.
 */
export interface LiveMedia {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  username?: string;
}
