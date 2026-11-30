/** Los counts `total_*` existen solo en el flujo con Facebook Login. */
export interface MediaDetail {
  id: string;
  /** IMAGE, VIDEO, CAROUSEL_ALBUM… */
  mediaType?: string;
  /** AD, FEED, REELS o STORY: decide qué métricas de insights valen. */
  mediaProductType?: string;
  permalink?: string;
  shortcode?: string;
  caption?: string;
  /** URL del CDN de Meta: caduca. */
  mediaUrl?: string;
  thumbnailUrl?: string;
  timestamp?: string;
  username?: string;
  likeCount?: number;
  commentsCount?: number;
  totalLikeCount?: number;
  totalCommentsCount?: number;
  altText?: string;
  isCommentEnabled?: boolean;
}

/** Meta no da permalink ni insights en los hijos. */
export interface MediaChild {
  id: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

/** Meta solo devuelve los que están en directo: al terminar, la lista queda vacía. */
export interface LiveMedia {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  username?: string;
}
