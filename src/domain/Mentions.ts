/**
 * Pieza de otra cuenta en la que mencionan a la nuestra (`mentioned_media`).
 * Meta la devuelve expandiendo el nodo de la cuenta: no hay permalink en esa
 * página, solo la URL del CDN, que caduca.
 */
export interface MentionedMedia {
  id: string;
  caption: string;
  mediaType?: string;
  mediaUrl?: string;
  /** Cuenta que publicó la pieza y mencionó a la nuestra. */
  username?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

/** Comentario de otra cuenta en el que mencionan a la nuestra (`mentioned_comment`). */
export interface MentionedComment {
  id: string;
  text: string;
  timestamp?: string;
  likeCount?: number;
  /** Pieza sobre la que se escribió el comentario. */
  mediaId?: string;
}
