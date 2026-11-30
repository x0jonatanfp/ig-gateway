export interface CollaborationInvite {
  mediaId: string;
  /** Cuenta que publicó la pieza e invita. */
  mediaOwnerUsername?: string;
  caption?: string;
  /** URL del CDN de Meta: caduca, hay que descargarla si se guarda. */
  mediaUrl?: string;
}

export interface CollaborativeMedia {
  id: string;
  permalink?: string;
  caption?: string;
  /** IMAGE, VIDEO, CAROUSEL_ALBUM… tal cual lo da Meta. */
  mediaType?: string;
  /** AD, FEED, REELS o STORY. */
  mediaProductType?: string;
  /** URL del CDN de Meta: caduca. */
  mediaUrl?: string;
  thumbnailUrl?: string;
  /** Cuenta que publicó la pieza. */
  username?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

/** Meta admite hasta 5 colaboradores por pieza. */
export interface Collaborator {
  id: string;
  username?: string;
  /** `Accepted` o `Pending`, tal cual lo devuelve Meta. */
  inviteStatus?: string;
}

export interface CollaborationInviteAnswer {
  mediaId: string;
  accepted: boolean;
  success: boolean;
}

/** Meta devuelve 10 por defecto; el tope propio evita pedir páginas de más. */
export const DEFAULT_COLLABORATION_LIMIT = 25;
export const MAX_COLLABORATION_LIMIT = 100;
