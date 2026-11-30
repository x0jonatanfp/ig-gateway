/**
 * Invitación de colaboración pendiente (`GET /{ig-user-id}/collaboration_invites`):
 * otra cuenta invita a esta a aparecer como colaboradora en una pieza suya.
 */
export interface CollaborationInvite {
  mediaId: string;
  /** Cuenta que publicó la pieza e invita. */
  mediaOwnerUsername?: string;
  caption?: string;
  /** URL del CDN de Meta: caduca, hay que descargarla si se guarda. */
  mediaUrl?: string;
}

/** Pieza en la que esta cuenta es colaboradora aceptada (`collaborative_media`). */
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

/** Colaborador de una pieza (`GET /{ig-media-id}/collaborators`); Meta admite hasta 5. */
export interface Collaborator {
  id: string;
  username?: string;
  /** `Accepted` o `Pending`, tal cual lo devuelve Meta. */
  inviteStatus?: string;
}

/** Resultado de aceptar o rechazar una invitación. */
export interface CollaborationInviteAnswer {
  mediaId: string;
  accepted: boolean;
  success: boolean;
}

/** Meta devuelve 10 por defecto; el tope propio evita pedir páginas de más. */
export const DEFAULT_COLLABORATION_LIMIT = 25;
export const MAX_COLLABORATION_LIMIT = 100;
