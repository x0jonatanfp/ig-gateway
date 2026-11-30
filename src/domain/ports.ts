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
  /** Etiqueta del audio original del vídeo; no elige música. */
  audioName?: string;
  audioId?: string;
  audioVolume?: number;
  videoVolume?: number;
  dryRun?: boolean;
  /** Compartido por todas las líneas de log de la publicación. */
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
  /** Resultados partidos por dimensión; solo con `breakdown`. */
  breakdown?: {
    dimensionKeys: readonly string[];
    results: readonly { dimensionValues: readonly string[]; value: number }[];
  };
}

export interface InstagramMediaItem {
  id: string;
  permalink: string;
  caption: string;
  /** IMAGE, CAROUSEL_ALBUM, VIDEO, REELS… tal cual lo devuelve Meta. */
  mediaType?: string;
  timestamp?: string;
  /** Cuenta que publicó la pieza; solo se pide en etiquetas. */
  username?: string;
}

/** Solo las últimas 24 h. */
export interface InstagramStory {
  id: string;
  mediaType?: string;
  /** `STORY`, o `REELS` si se compartió como reel. */
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  /** Meta la omite en vídeos con audio con derechos de autor. */
  mediaUrl?: string;
  thumbnailUrl?: string;
}

export interface DeletedMedia {
  id: string;
  deleted: boolean;
}

export interface DiscoveredMediaChild {
  mediaType?: string;
  mediaUrl?: string;
}

/** `mediaUrl` y `thumbnailUrl` son URLs del CDN de Meta que caducan: hay que descargarlas. */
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
  /** Irreversible. */
  deleteMedia(account: Account, mediaId: string): Promise<DeletedMedia>;
  listStories(account: Account, limit?: number): Promise<readonly InstagramStory[]>;
  listReplies(account: Account, commentId: string): Promise<readonly Comment[]>;
  replyToComment(account: Account, commentId: string, text: string): Promise<Comment>;
  listTags(account: Account, limit?: number): Promise<readonly InstagramMediaItem[]>;
  getMentionedMedia(account: Account, mediaId: string): Promise<MentionedMedia>;
  getMentionedComment(account: Account, commentId: string): Promise<MentionedComment>;
  replyToMention(account: Account, mediaId: string, message: string, commentId?: string): Promise<Comment>;
  /** Ocupa plaza del límite de hashtags (30 cada 7 días). */
  searchHashtag(account: Account, query: string): Promise<Hashtag>;
  getHashtag(account: Account, hashtagId: string): Promise<Hashtag>;
  listHashtagMedia(account: Account, hashtagId: string, feed: HashtagFeed, limit?: number): Promise<readonly HashtagMedia[]>;
  /** Los que ocupan plaza del límite de 7 días. */
  listRecentlySearchedHashtags(account: Account, limit?: number): Promise<readonly Hashtag[]>;
  publishStory(request: PublishRequest): Promise<Publication>;
  getInsights(account: Account, mediaId?: string, query?: InsightsQuery): Promise<readonly Insight[]>;
  getMedia(account: Account, mediaId: string): Promise<MediaDetail>;
  /** Meta no da permalink ni insights en los hijos. */
  listMediaChildren(account: Account, mediaId: string): Promise<readonly MediaChild[]>;
  /** Solo los que emiten ahora. */
  listLiveMedia(account: Account, limit?: number): Promise<readonly LiveMedia[]>;
  getAudio(account: Account, audioId: string): Promise<AudioTrack>;
  listCollaborationInvites(account: Account, limit?: number): Promise<readonly CollaborationInvite[]>;
  respondToCollaborationInvite(account: Account, mediaId: string, accept: boolean): Promise<CollaborationInviteAnswer>;
  listCollaborativeMedia(account: Account, limit?: number): Promise<readonly CollaborativeMedia[]>;
  listCollaborators(account: Account, mediaId: string): Promise<readonly Collaborator[]>;
  /** Escritura real en la cuenta: se ve en la app de la otra persona. */
  setLike(account: Account, target: LikeTarget, liked: boolean): Promise<LikeResult>;
  getOnlineFollowers(account: Account): Promise<readonly OnlineFollowersDay[]>;
  listMedia(account: Account, limit?: number): Promise<readonly InstagramMediaItem[]>;
  searchAudio(account: Account, audioType: AudioType, searchQuery?: string, limit?: number): Promise<readonly AudioTrack[]>;
  discoverAccount(account: Account, username: string, limit?: number): Promise<DiscoveredAccount>;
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
  /** Con `accountName`, `projectPath` puede ir vacío. */
  resolve(projectPath: string, explicitEnvFile?: string, accountName?: string): Promise<Account>;
}

export interface PublicationLogPort {
  find(id: string): Promise<Publication | undefined>;
  findByIdempotencyKey(key: string): Promise<Publication | undefined>;
  append(publication: Publication): Promise<void>;
  appendEvent(event: Record<string, unknown>): Promise<void>;
}
