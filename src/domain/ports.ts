import type { Account } from './Account.js';
import type { OnlineFollowersDay } from './ActiveHours.js';
import type { AudioTrack, AudioType } from './Audio.js';
import type { Caption } from './Caption.js';
import type { CollaborationInvite, CollaborationInviteAnswer, CollaborativeMedia, Collaborator } from './Collaboration.js';
import type { Hashtag, HashtagFeed, HashtagMedia } from './Hashtags.js';
import type { InsightsQuery } from './Insights.js';
import type { LikeResult, LikeTarget } from './Likes.js';
import type { MediaItem, MediaType, UserTag } from './MediaItem.js';
import type { LiveMedia, MediaChild, MediaDetail } from './MediaDetail.js';
import type { MentionedComment, MentionedMedia } from './Mentions.js';
import type { Publication } from './Publication.js';
import type { Quota } from './Quota.js';

export interface PublishRequest {
  account: Account;
  type: MediaType;
  media: readonly MediaItem[];
  caption: Caption;
  altText?: string;
  userTags?: readonly UserTag[];
  collaborators?: readonly string[];
  locationId?: string;
  shareToFeed?: boolean;
  coverUrl?: string;
  thumbOffset?: number;
  /** Etiqueta del audio original del vídeo (`audio_name`); no elige música. */
  audioName?: string;
  /** Audio de la biblioteca de Meta que se adjunta al reel (`audio_configuration`). */
  audioId?: string;
  audioVolume?: number;
  videoVolume?: number;
  dryRun?: boolean;
  /** Id que comparten todas las líneas de log de esta publicación (lo genera el caso de uso). */
  correlationId?: string;
}

export interface Comment {
  id: string;
  text: string;
  username: string;
  createdAt: string;
  hidden?: boolean;
}

export interface Insight {
  name: string;
  values: readonly { value: number; endTime?: string }[];
  /** Solo con `breakdown`: los resultados llegan partidos por dimensión. */
  breakdown?: {
    dimensionKeys: readonly string[];
    results: readonly { dimensionValues: readonly string[]; value: number }[];
  };
}

/** Pieza publicada en la cuenta, tal y como la devuelve la Graph API. */
export interface InstagramMediaItem {
  id: string;
  /** URL canónica del post (https://www.instagram.com/p/<shortcode>/). */
  permalink: string;
  caption: string;
  /** IMAGE, CAROUSEL_ALBUM, VIDEO, REELS… (tal cual lo devuelve Meta). */
  mediaType?: string;
  timestamp?: string;
  /** Cuenta que publicó la pieza; solo se pide en etiquetas. */
  username?: string;
}

/** Historia activa de la cuenta (`GET /{ig-user-id}/stories`, solo 24 h). */
export interface InstagramStory {
  id: string;
  mediaType?: string;
  /** `STORY` o `REELS` (historia compartida como reel) según Meta. */
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  /** Meta la omite en vídeos con audio con derechos de autor. */
  mediaUrl?: string;
  thumbnailUrl?: string;
}

/** Resultado de borrar una pieza: irreversible y sin reintento. */
export interface DeletedMedia {
  id: string;
  deleted: boolean;
}

/** Hijo de un carrusel de una cuenta ajena. */
export interface DiscoveredMediaChild {
  mediaType?: string;
  mediaUrl?: string;
}

/**
 * Publicación de una cuenta ajena (Business Discovery). `mediaUrl` y
 * `thumbnailUrl` son URLs del CDN de Meta que caducan: quien las consume debe
 * descargarlas, no guardarlas como enlace.
 */
export interface DiscoveredMedia {
  id: string;
  permalink: string;
  caption: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
  children?: readonly DiscoveredMediaChild[];
}

/** Datos públicos de otra cuenta profesional de Instagram. */
export interface DiscoveredAccount {
  username: string;
  name?: string;
  biography?: string;
  website?: string;
  profilePictureUrl?: string;
  followersCount?: number;
  mediaCount?: number;
  media: readonly DiscoveredMedia[];
}

export interface InstagramGatewayPort {
  checkAccount(account: Account): Promise<Account>;
  getQuota(account: Account): Promise<Quota>;
  publish(request: PublishRequest): Promise<Publication>;
  moderateComment(account: Account, mediaId: string, action: 'list' | 'reply' | 'hide' | 'unhide' | 'delete' | 'open' | 'close', value?: string): Promise<Comment | Comment[]>;
  /** Borra una pieza publicada (post, carrusel, reel o historia). Irreversible. */
  deleteMedia(account: Account, mediaId: string): Promise<DeletedMedia>;
  /** Historias activas de la cuenta. */
  listStories(account: Account, limit?: number): Promise<readonly InstagramStory[]>;
  /** Respuestas de un comentario concreto. */
  listReplies(account: Account, commentId: string): Promise<readonly Comment[]>;
  /** Responde a un comentario concreto. */
  replyToComment(account: Account, commentId: string, text: string): Promise<Comment>;
  /** Piezas de otras cuentas en las que han etiquetado a esta (`GET /{ig-user-id}/tags`). */
  listTags(account: Account, limit?: number): Promise<readonly InstagramMediaItem[]>;
  /** Pieza en la que mencionan a la cuenta (`mentioned_media`). */
  getMentionedMedia(account: Account, mediaId: string): Promise<MentionedMedia>;
  /** Comentario en el que mencionan a la cuenta (`mentioned_comment`). */
  getMentionedComment(account: Account, commentId: string): Promise<MentionedComment>;
  /** Comenta en una mención (`POST /{ig-user-id}/mentions`). */
  replyToMention(account: Account, mediaId: string, message: string, commentId?: string): Promise<Comment>;
  /** Id de un hashtag por su nombre (`GET /ig_hashtag_search`). */
  searchHashtag(account: Account, query: string): Promise<Hashtag>;
  /** Datos de un hashtag por su id. */
  getHashtag(account: Account, hashtagId: string): Promise<Hashtag>;
  /** Piezas públicas de un hashtag, las más populares o las recientes. */
  listHashtagMedia(account: Account, hashtagId: string, feed: HashtagFeed, limit?: number): Promise<readonly HashtagMedia[]>;
  /** Hashtags que ocupan plaza del límite de 30 en la ventana de 7 días. */
  listRecentlySearchedHashtags(account: Account, limit?: number): Promise<readonly Hashtag[]>;
  publishStory(request: PublishRequest): Promise<Publication>;
  /** Insights de una pieza (con `mediaId`) o de la cuenta. Sin consulta, las métricas de siempre. */
  getInsights(account: Account, mediaId?: string, query?: InsightsQuery): Promise<readonly Insight[]>;
  /** Pieza por su id, con `mediaProductType` y sus contadores. */
  getMedia(account: Account, mediaId: string): Promise<MediaDetail>;
  /** Hijos de un carrusel, sin permalink ni insights (Meta no los da en hijos). */
  listMediaChildren(account: Account, mediaId: string): Promise<readonly MediaChild[]>;
  /** Directos en emisión en este momento. */
  listLiveMedia(account: Account, limit?: number): Promise<readonly LiveMedia[]>;
  /** Metadatos de un audio de la biblioteca de Meta por id (`GET /{ig-audio-id}`). */
  getAudio(account: Account, audioId: string): Promise<AudioTrack>;
  /** Invitaciones de colaboración pendientes. */
  listCollaborationInvites(account: Account, limit?: number): Promise<readonly CollaborationInvite[]>;
  /** Acepta o rechaza una invitación; Meta responde `success`. */
  respondToCollaborationInvite(account: Account, mediaId: string, accept: boolean): Promise<CollaborationInviteAnswer>;
  /** Piezas en las que esta cuenta aparece como colaboradora. */
  listCollaborativeMedia(account: Account, limit?: number): Promise<readonly CollaborativeMedia[]>;
  /** Colaboradores de una pieza y el estado de su invitación. */
  listCollaborators(account: Account, mediaId: string): Promise<readonly Collaborator[]>;
  /** Da o quita un like a una pieza o a un comentario. Escritura real e irreversible desde la app de la otra cuenta. */
  setLike(account: Account, target: LikeTarget, liked: boolean): Promise<LikeResult>;
  /** Seguidores en línea por hora de los últimos días (`online_followers`). */
  getOnlineFollowers(account: Account): Promise<readonly OnlineFollowersDay[]>;
  /** Piezas ya publicadas en la cuenta, con su permalink canónico. */
  listMedia(account: Account, limit?: number): Promise<readonly InstagramMediaItem[]>;
  /** Biblioteca de audio de Instagram para adjuntar a un reel (solo lectura). */
  searchAudio(account: Account, audioType: AudioType, searchQuery?: string, limit?: number): Promise<readonly AudioTrack[]>;
  /** Lectura pública de OTRA cuenta Business/Creator por su username (solo lectura). */
  discoverAccount(account: Account, username: string, limit?: number): Promise<DiscoveredAccount>;
  /** Diagnóstico opcional: cuántas llamadas se han hecho a Meta. */
  getCallStats?(): { callsLastHour: number; callsLastMinute: number; maxCallsPerMinute: number };
}

export interface MediaInput {
  path: string;
  mimeType?: string;
  originalPath?: string;
  type?: MediaType;
  altText?: string;
  userTags?: readonly UserTag[];
  collaborators?: readonly string[];
  locationId?: string;
  shareToFeed?: boolean;
  coverUrl?: string;
  thumbOffset?: number;
  audioName?: string;
}

export interface MediaStagingPort {
  stage(inputs: readonly MediaInput[], project?: string): Promise<readonly MediaItem[]>;
  cleanup(items: readonly MediaItem[]): Promise<void>;
  sweep(ttlMs: number, now?: number): Promise<number>;
}

export interface AccountResolverPort {
  /** `accountName` elige una cuenta del registro del gateway; con él, `projectPath` puede ir vacío. */
  resolve(projectPath: string, explicitEnvFile?: string, accountName?: string): Promise<Account>;
}

export interface PublicationLogPort {
  find(id: string): Promise<Publication | undefined>;
  findByIdempotencyKey(key: string): Promise<Publication | undefined>;
  append(publication: Publication): Promise<void>;
  appendEvent(event: Record<string, unknown>): Promise<void>;
}
