import { randomUUID } from 'node:crypto';
import type { Account } from '../../domain/Account.js';
import type { Publication } from '../../domain/Publication.js';
import { createQuota, type Quota } from '../../domain/Quota.js';
import { PublicationError, invalidRequestError } from '../../domain/PublicationError.js';
import type { Comment, DeletedMedia, DiscoveredAccount, DiscoveredMedia, Insight, InstagramGatewayPort, InstagramMediaItem, InstagramStory, PublishRequest } from '../../domain/ports.js';
import type { OnlineFollowersDay } from '../../domain/ActiveHours.js';
import { DEFAULT_AUDIO_LIMIT, MAX_AUDIO_LIMIT, validateAudioVolume, type AudioTrack, type AudioType } from '../../domain/Audio.js';
import { containerFailureDetail, containerFailureSubcode } from '../../domain/ContainerStatus.js';
import type { CollaborationInvite, CollaborationInviteAnswer, CollaborativeMedia, Collaborator } from '../../domain/Collaboration.js';
import type { InsightsQuery } from '../../domain/Insights.js';
import type { LikeResult, LikeTarget } from '../../domain/Likes.js';
import type { LiveMedia, MediaChild, MediaDetail } from '../../domain/MediaDetail.js';
import type { Hashtag, HashtagFeed, HashtagMedia } from '../../domain/Hashtags.js';
import type { MentionedComment, MentionedMedia } from '../../domain/Mentions.js';
import { appLogger } from '../logging/Logger.js';
import { GraphTransport, type GraphRequest, type GraphResponse, type RequestMethod } from './GraphTransport.js';
import { getMentionedComment as fetchMentionedComment, getMentionedMedia as fetchMentionedMedia, listTags as fetchTags, replyToMention as postMentionReply } from './GraphMentions.js';
import { getHashtag as fetchHashtag, listHashtagMedia as fetchHashtagMedia, listRecentlySearchedHashtags as fetchRecentlySearchedHashtags, searchHashtag as fetchHashtagId } from './GraphHashtags.js';
import { listCollaborationInvites as fetchCollaborationInvites, listCollaborativeMedia as fetchCollaborativeMedia, listCollaborators as fetchCollaborators, respondToCollaborationInvite as answerCollaborationInvite } from './GraphCollaboration.js';
import { setLike as sendLike } from './GraphLikes.js';
import { getAudio as fetchAudio } from './GraphAudio.js';
import { getInsights as fetchInsights } from './GraphInsights.js';
import { getMedia as fetchMedia, listLiveMedia as fetchLiveMedia, listMediaChildren as fetchMediaChildren } from './GraphMedia.js';

export interface GraphClientOptions {
  version?: string;
  fetcher?: typeof fetch;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  pollTimeoutMs?: number;
  quotaTtlMs?: number;
  maxCallsPerMinute?: number;
  now?: () => number;
  callsLogPath?: string;
  baseUrl?: string;
  dryRun?: boolean;
  sleep?: (milliseconds: number) => Promise<void>;
  /** Reintentos de la descarga de la imagen por parte de Meta (subcode 2207003). */
  mediaAttempts?: number;
  mediaRetryDelayMs?: number;
}

interface PollProfile {
  intervalMs: number;
  maxAttempts: number;
  timeoutMs: number;
}

/** Última estable de Meta (v27.0, nov-2026); `IG_GRAPH_VERSION` la sobrescribe. */
export const DEFAULT_GRAPH_VERSION = 'v27.0';

export class GraphClient implements InstagramGatewayPort {
  private readonly transport: GraphTransport;
  /** Petición suelta para los módulos de menciones y hashtags. */
  private readonly graph: GraphRequest;
  private readonly dryRun: boolean;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly quotaTtlMs: number;
  private readonly imagePolls: PollProfile;
  private readonly videoPolls: PollProfile;
  private readonly quotaCache = new Map<string, { quota: Quota; at: number }>();
  private readonly now: () => number;
  private readonly mediaAttempts: number;
  private readonly mediaRetryDelayMs: number;

  constructor(options: GraphClientOptions = {}) {
    // Token, freno de llamadas, contador y traducción de errores viven en GraphTransport.
    this.transport = new GraphTransport({
      ...(options.version === undefined ? {} : { version: options.version }),
      ...(options.fetcher === undefined ? {} : { fetcher: options.fetcher }),
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      ...(options.maxCallsPerMinute === undefined ? {} : { maxCallsPerMinute: options.maxCallsPerMinute }),
      ...(options.now === undefined ? {} : { now: options.now }),
      ...(options.callsLogPath === undefined ? {} : { callsLogPath: options.callsLogPath }),
      ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
    });
    this.graph = (account, path, params, method) => this.transport.request(account, path, params, method);
    // Sondeo adaptativo: las fotos están listas en uno o dos intentos; los vídeos tardan minutos.
    this.imagePolls = {
      intervalMs: options.pollIntervalMs ?? 2_000,
      maxAttempts: options.maxPollAttempts ?? 15,
      timeoutMs: options.pollTimeoutMs ?? 45_000,
    };
    this.videoPolls = {
      intervalMs: options.pollIntervalMs ?? 3_000,
      maxAttempts: options.maxPollAttempts ?? 60,
      timeoutMs: options.pollTimeoutMs ?? 6 * 60_000,
    };
    // La cuota cambia despacio: se cachea para no preguntarla en cada publicación.
    this.quotaTtlMs = options.quotaTtlMs ?? Number(process.env.IG_QUOTA_TTL_MS ?? 5 * 60_000);
    this.now = options.now ?? Date.now;
    this.dryRun = options.dryRun ?? process.env.IG_DRY_RUN === '1';
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    // Meta descarga él la URL pública y esa descarga caduca según la conexión (subcode 2207003).
    this.mediaAttempts = options.mediaAttempts ?? Number(process.env.IG_MEDIA_ATTEMPTS ?? 6);
    this.mediaRetryDelayMs = options.mediaRetryDelayMs ?? Number(process.env.IG_MEDIA_RETRY_DELAY_MS ?? 2_000);
  }

  getCallStats(): { callsLastHour: number; callsLastMinute: number; maxCallsPerMinute: number } {
    return this.transport.getCallStats();
  }

  private request<T extends GraphResponse>(account: Account, path: string, params: Record<string, string>, method: RequestMethod = 'GET'): Promise<T> {
    return this.transport.request<T>(account, path, params, method);
  }

  async checkAccount(account: Account): Promise<Account> {
    // Con token de Página, `/me` es la Página: la cuenta de Instagram va por su id.
    const result = await this.request<GraphResponse>(account, `/${account.id}`, { fields: 'id,username,name,media_count,followers_count,biography,website' });
    return {
      ...account,
      id: result.id ?? account.id,
      username: result.username ?? account.username,
      ...(result.name === undefined ? {} : { name: result.name }),
      ...(result.media_count === undefined ? {} : { mediaCount: result.media_count }),
      ...(result.followers_count === undefined ? {} : { followersCount: result.followers_count }),
      ...(result.biography === undefined ? {} : { biography: result.biography }),
      ...(result.website === undefined ? {} : { website: result.website }),
    };
  }

  async getQuota(account: Account, options: { refresh?: boolean } = {}): Promise<Quota> {
    const cached = this.quotaCache.get(account.id);
    const fresh = cached !== undefined
      && options.refresh !== true
      && Date.now() - cached.at < this.quotaTtlMs
      // Con poco margen se pregunta siempre: mejor gastar una llamada que publicar sin cuota.
      && cached.quota.quotaRemaining > cached.quota.quotaTotal * 0.2;
    if (fresh) return cached.quota;

    const result = await this.request<GraphResponse>(account, `/${account.id}/content_publishing_limit`, { fields: 'quota_usage,config' });
    const quota = result.data?.[0] as { quota_usage?: number; config?: { quota_total?: number; quota_duration?: number } } | undefined;
    const quotaUsage = quota?.quota_usage ?? result.quota_usage ?? 0;
    const quotaTotal = quota?.config?.quota_total ?? result.config?.quota_total ?? 100;
    const quotaDuration = quota?.config?.quota_duration ?? result.config?.quota_duration;
    const value = createQuota(quotaUsage, quotaTotal, quotaDuration);
    this.quotaCache.set(account.id, { quota: value, at: Date.now() });
    return value;
  }

  /** Sube uno la cuota cacheada tras publicar, sin gastar llamada. */
  private bumpCachedQuota(accountId: string): void {
    const cached = this.quotaCache.get(accountId);
    if (!cached) return;
    this.quotaCache.set(accountId, {
      at: Date.now(),
      quota: createQuota(cached.quota.quotaUsage + 1, cached.quota.quotaTotal, cached.quota.quotaDuration),
    });
  }

  async publish(request: PublishRequest): Promise<Publication> {
    // Todas las líneas de una publicación comparten este id; si no llega, se genera aquí.
    const correlationId = request.correlationId ?? `publish-${randomUUID()}`;
    if (request.type === 'story' && request.collaborators?.length) {
      throw new PublicationError('Collaborators are not supported for stories', { code: 'INVALID_REQUEST', retryable: false, status: 400 });
    }
    if (request.collaborators && request.collaborators.length > 3) {
      throw new PublicationError('Instagram supports at most 3 collaborators', { code: 'INVALID_REQUEST', retryable: false, status: 400 });
    }
    if (request.audioId !== undefined && request.type !== 'reel') throw invalidRequestError('audio_id is supported only for reels');
    if (request.audioId === undefined && (request.audioVolume !== undefined || request.videoVolume !== undefined)) throw invalidRequestError('audio_volume and video_volume require audio_id');
    if (request.dryRun || this.dryRun) {
      appLogger.info('publish dry run', { correlationId, type: request.type, pieces: request.media.length });
      return {
        id: `dry-run-${Date.now()}`,
        accountId: request.account.id,
        mediaIds: request.media.map((item) => item.id),
        type: request.type,
        caption: request.caption.value,
        status: 'created',
        createdAt: new Date().toISOString(),
      };
    }
    const containerIds: string[] = [];
    for (const media of request.media) {
      const containerId = await this.createMediaContainer(request, media, correlationId);
      // Meta rechaza el carrusel si un hijo de vídeo no ha terminado de procesarse.
      if (request.type === 'carousel' && isVideoMedia(media)) await this.waitForContainer(request.account, containerId, true, correlationId);
      containerIds.push(containerId);
    }

    let creationId = containerIds[0] ?? '';
    if (request.type === 'carousel') {
      const carouselParams: Record<string, string> = {
        media_type: 'CAROUSEL',
        children: containerIds.join(','),
        caption: request.caption.value,
      };
      this.addCommonParams(carouselParams, request, { allowAltText: false, allowUserTags: false, allowCollaborators: true, allowLocation: false, allowShareToFeed: false });
      const carousel = await this.request<GraphResponse>(request.account, `/${request.account.id}/media`, carouselParams, 'POST');
      if (!carousel.id) throw new PublicationError('Graph did not return a carousel container id', { code: 'REMOTE_FAILURE', retryable: true });
      creationId = carousel.id;
      appLogger.info('carousel container created', { correlationId, containerId: carousel.id, children: containerIds.length });
    }

    const isVideo = request.type === 'reel' || request.media.some(isVideoMedia);
    await this.waitForContainer(request.account, creationId, isVideo, correlationId);
    const publishStartedAt = this.now();
    let published: GraphResponse;
    appLogger.info('media_publish sent', { correlationId, containerId: creationId });
    try {
      published = await this.request<GraphResponse>(request.account, `/${request.account.id}/media_publish`, { creation_id: creationId }, 'POST');
    } catch (error) {
      // Meta llega a publicar y responde «limit reached» (código 4): reintentar a ciegas duplicó el post (12-sep).
      const verdict = await this.verifyPublication(request.account, request.caption.value, publishStartedAt, correlationId);
      if (verdict.outcome === 'published') {
        appLogger.warn('media_publish failed but the publication exists', { correlationId, containerId: creationId, remoteId: verdict.mediaId });
        this.bumpCachedQuota(request.account.id);
        return {
          id: `publication-${verdict.mediaId}`,
          accountId: request.account.id,
          mediaIds: request.media.map((item) => item.id),
          type: request.type,
          caption: request.caption.value,
          status: 'published',
          remoteId: verdict.mediaId,
          recovered: true,
          createdAt: new Date().toISOString(),
        };
      }
      const detail = error instanceof PublicationError
        ? `${error.code}${error.subcode === undefined ? '' : `/${error.subcode}`}: ${error.message}`
        : String(error);
      if (verdict.outcome === 'absent') {
        // Comprobado en la cuenta: no salió, así que reintentar es seguro.
        throw new PublicationError(
          `La publicación no salió (comprobado en la cuenta). ${detail}`,
          { code: 'REMOTE_FAILURE', retryable: true, cause: error },
        );
      }
      throw new PublicationError(
        `No se pudo confirmar la publicación (container ${creationId}). Comprueba la cuenta antes de reintentar. ${detail}`,
        { code: 'UNKNOWN', retryable: false, cause: error },
      );
    }
    if (!published.id) throw new PublicationError('Graph did not return a published media id', { code: 'REMOTE_FAILURE', retryable: true });
    appLogger.info('media_publish accepted', { correlationId, containerId: creationId, remoteId: published.id });
    this.bumpCachedQuota(request.account.id);
    return { id: `publication-${published.id}`, accountId: request.account.id, mediaIds: request.media.map((item) => item.id), type: request.type, caption: request.caption.value, status: 'published', remoteId: published.id, createdAt: new Date().toISOString() };
  }

  async publishStory(request: PublishRequest): Promise<Publication> { return this.publish({ ...request, type: 'story' }); }

  /** Audio API del 1-jun-2026: `music` o `original_sound`; sin `search_query`, lo que está de moda. */
  async searchAudio(account: Account, audioType: AudioType, searchQuery?: string, limit = DEFAULT_AUDIO_LIMIT): Promise<readonly AudioTrack[]> {
    const params: Record<string, string> = {
      audio_type: audioType,
      user_id: account.id,
      limit: String(Math.min(limit, MAX_AUDIO_LIMIT)),
    };
    if (searchQuery !== undefined && searchQuery !== '') params.search_query = searchQuery;
    const response = await this.request<GraphResponse>(account, '/ig_audio', params);
    // La lista llega en `audio`, no en `data`.
    const entries = response.audio ?? [];
    return entries.flatMap((entry) => {
      const audioId = typeof entry.audio_id === 'string' ? entry.audio_id : undefined;
      if (!audioId) return [];
      // `download_url` es una descarga temporal; el enlace a la app es estable.
      const preview = typeof entry.on_platform_audio_preview_link === 'string'
        ? entry.on_platform_audio_preview_link
        : typeof entry.download_url === 'string' ? entry.download_url : undefined;
      return [{
        audioId,
        ...(typeof entry.title === 'string' ? { title: entry.title } : {}),
        ...(typeof entry.display_artist === 'string' ? { displayArtist: entry.display_artist } : {}),
        ...(typeof entry.ig_username === 'string' ? { username: entry.ig_username } : {}),
        ...(typeof entry.audio_type === 'string' ? { audioType: entry.audio_type } : {}),
        ...(typeof entry.duration_in_ms === 'number' ? { durationMs: entry.duration_in_ms } : {}),
        ...(preview === undefined ? {} : { previewUrl: preview }),
        ...(typeof entry.cover_artwork_thumbnail_uri === 'string' ? { coverArtworkUri: entry.cover_artwork_thumbnail_uri } : {}),
      } satisfies AudioTrack];
    });
  }

  async moderateComment(account: Account, mediaId: string, action: 'list' | 'reply' | 'hide' | 'unhide' | 'delete' | 'open' | 'close', value?: string): Promise<Comment | Comment[]> {
    if (action === 'list') {
      const response = await this.request<GraphResponse>(account, `/${mediaId}/comments`, { fields: 'id,text,username,timestamp' });
      return (response.data ?? response.comments?.data ?? []) as unknown as Comment[];
    }
    if (action === 'open' || action === 'close') {
      const response = await this.request<GraphResponse>(account, `/${mediaId}`, { comment_enabled: action === 'open' ? 'true' : 'false' }, 'POST');
      return { id: response.id ?? mediaId, text: '', username: '', createdAt: new Date().toISOString() };
    }
    if (action === 'delete') {
      // El id aquí es el del comentario, no el de la pieza.
      const response = await this.request<GraphResponse>(account, `/${mediaId}`, {}, 'DELETE');
      return { id: response.id ?? mediaId, text: '', username: '', createdAt: new Date().toISOString() };
    }
    const endpoint = action === 'reply' ? `/${mediaId}/comments` : `/${mediaId}`;
    const params: Record<string, string> = action === 'reply' ? { message: value ?? '' } : { hide: String(action === 'hide') };
    const result = await this.request<GraphResponse>(account, endpoint, params, 'POST');
    return { id: result.id ?? mediaId, text: value ?? '', username: '', createdAt: new Date().toISOString(), ...(action === 'hide' || action === 'unhide' ? { hidden: action === 'hide' } : {}) };
  }

  /** Meta exige `instagram_manage_contents`; un carrusel se borra por el id del contenedor, nunca por un hijo. */
  async deleteMedia(account: Account, mediaId: string): Promise<DeletedMedia> {
    const response = await this.request<GraphResponse>(account, `/${mediaId}`, {}, 'DELETE');
    return { id: response.deleted_id ?? mediaId, deleted: response.success !== false };
  }

  /** Historias activas (Meta solo las devuelve durante 24 h). */
  async listStories(account: Account, limit = 25): Promise<readonly InstagramStory[]> {
    const cap = Math.min(limit, 100);
    const items: InstagramStory[] = [];
    let after = '';
    for (let page = 0; page < 10; page += 1) {
      // `media_url` se omite si el vídeo lleva audio con derechos: puede faltar.
      const params: Record<string, string> = { fields: 'id,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url', limit: String(cap) };
      if (after) params.after = after;
      const response = await this.request<GraphResponse>(account, `/${account.id}/stories`, params);
      for (const entry of response.data ?? []) {
        const id = typeof entry.id === 'string' ? entry.id : undefined;
        if (!id) continue;
        items.push({
          id,
          ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
          ...(typeof entry.media_product_type === 'string' ? { mediaProductType: entry.media_product_type } : {}),
          ...(typeof entry.permalink === 'string' ? { permalink: entry.permalink } : {}),
          ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
          ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
          ...(typeof entry.thumbnail_url === 'string' ? { thumbnailUrl: entry.thumbnail_url } : {}),
        });
      }
      after = response.paging?.cursors?.after ?? '';
      if (!response.paging?.next || !after || items.length >= cap) break;
    }
    return items.slice(0, cap);
  }

  /** Solo con comentarios de primer nivel y no borrados. */
  async listReplies(account: Account, commentId: string): Promise<readonly Comment[]> {
    const response = await this.request<GraphResponse>(account, `/${commentId}/replies`, { fields: 'id,text,username,timestamp' });
    return (response.data ?? []).flatMap((entry) => {
      const id = typeof entry.id === 'string' ? entry.id : undefined;
      if (!id) return [];
      return [{
        id,
        text: typeof entry.text === 'string' ? entry.text : '',
        username: typeof entry.username === 'string' ? entry.username : '',
        createdAt: typeof entry.timestamp === 'string' ? entry.timestamp : '',
      } satisfies Comment];
    });
  }

  async replyToComment(account: Account, commentId: string, text: string): Promise<Comment> {
    const response = await this.request<GraphResponse>(account, `/${commentId}/replies`, { message: text }, 'POST');
    return { id: response.id ?? commentId, text, username: '', createdAt: new Date().toISOString() };
  }

  // Menciones, hashtags y compañía reciben `graph`; aquí solo se delega.

  async listTags(account: Account, limit?: number): Promise<readonly InstagramMediaItem[]> {
    return fetchTags(this.graph, account, limit);
  }

  async getMentionedMedia(account: Account, mediaId: string): Promise<MentionedMedia> {
    return fetchMentionedMedia(this.graph, account, mediaId);
  }

  async getMentionedComment(account: Account, commentId: string): Promise<MentionedComment> {
    return fetchMentionedComment(this.graph, account, commentId);
  }

  async replyToMention(account: Account, mediaId: string, message: string, commentId?: string): Promise<Comment> {
    return postMentionReply(this.graph, account, mediaId, message, commentId);
  }

  /** Ocupa plaza del límite de hashtags (30 cada 7 días). */
  async searchHashtag(account: Account, query: string): Promise<Hashtag> {
    return fetchHashtagId(this.graph, account, query);
  }

  async getHashtag(account: Account, hashtagId: string): Promise<Hashtag> {
    return fetchHashtag(this.graph, account, hashtagId);
  }

  async listHashtagMedia(account: Account, hashtagId: string, feed: HashtagFeed, limit?: number): Promise<readonly HashtagMedia[]> {
    return fetchHashtagMedia(this.graph, account, hashtagId, feed, limit);
  }

  /** Los que ocupan plaza del límite de 7 días ahora mismo. */
  async listRecentlySearchedHashtags(account: Account, limit?: number): Promise<readonly Hashtag[]> {
    return fetchRecentlySearchedHashtags(this.graph, account, limit);
  }

  async getInsights(account: Account, mediaId?: string, query: InsightsQuery = {}): Promise<readonly Insight[]> {
    // Las métricas y el alcance los decide el caso de uso; aquí solo se llama a Meta.
    return fetchInsights(this.graph, account, mediaId, query);
  }

  async getMedia(account: Account, mediaId: string): Promise<MediaDetail> {
    return fetchMedia(this.graph, account, mediaId);
  }

  async listMediaChildren(account: Account, mediaId: string): Promise<readonly MediaChild[]> {
    return fetchMediaChildren(this.graph, account, mediaId);
  }

  /** Meta no guarda histórico: solo los que emiten ahora. */
  async listLiveMedia(account: Account, limit?: number): Promise<readonly LiveMedia[]> {
    return fetchLiveMedia(this.graph, account, limit);
  }

  async getAudio(account: Account, audioId: string): Promise<AudioTrack> {
    return fetchAudio(this.graph, account, audioId);
  }

  async listCollaborationInvites(account: Account, limit?: number): Promise<readonly CollaborationInvite[]> {
    return fetchCollaborationInvites(this.graph, account, limit);
  }

  async respondToCollaborationInvite(account: Account, mediaId: string, accept: boolean): Promise<CollaborationInviteAnswer> {
    return answerCollaborationInvite(this.graph, account, mediaId, accept);
  }

  async listCollaborativeMedia(account: Account, limit?: number): Promise<readonly CollaborativeMedia[]> {
    return fetchCollaborativeMedia(this.graph, account, limit);
  }

  async listCollaborators(account: Account, mediaId: string): Promise<readonly Collaborator[]> {
    return fetchCollaborators(this.graph, account, mediaId);
  }

  async setLike(account: Account, target: LikeTarget, liked: boolean): Promise<LikeResult> {
    return sendLike(this.graph, account, target, liked);
  }

  /** Meta guarda 30 días y sin `since`/`until` devuelve dos días aún sin calcular: se piden 29. */
  async getOnlineFollowers(account: Account): Promise<readonly OnlineFollowersDay[]> {
    const until = Math.floor(Date.now() / 1000);
    const since = until - 29 * 86_400;
    const response = await this.request<GraphResponse>(account, `/${account.id}/insights`, { metric: 'online_followers', period: 'lifetime', since: String(since), until: String(until) });
    const values = response.data?.[0]?.values;
    if (!Array.isArray(values)) return [];
    return (values as Array<{ value?: Record<string, number>; end_time?: string }>).map((item) => ({ endTime: item.end_time ?? '', counts: item.value ?? {} }));
  }

  /** El permalink no se deduce del id: se pide a la API y se devuelve con cada pieza. */
  async listMedia(account: Account, limit = 50): Promise<readonly InstagramMediaItem[]> {
    const items: InstagramMediaItem[] = [];
    let after = '';
    // Tope de 10 páginas para que una cuenta enorme no dispare llamadas.
    for (let page = 0; page < 10; page += 1) {
      const params: Record<string, string> = { fields: 'id,permalink,caption,media_type,timestamp', limit: String(Math.min(limit, 50)) };
      if (after) params.after = after;
      const response = await this.request<GraphResponse>(account, `/${account.id}/media`, params);
      for (const entry of response.data ?? []) {
        const id = typeof entry.id === 'string' ? entry.id : undefined;
        const permalink = typeof entry.permalink === 'string' ? entry.permalink : undefined;
        if (!id || !permalink) continue;
        items.push({
          id,
          permalink,
          caption: typeof entry.caption === 'string' ? entry.caption : '',
          ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
          ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
        });
      }
      after = response.paging?.cursors?.after ?? '';
      if (!response.paging?.next || !after || items.length >= limit) break;
    }
    return items.slice(0, limit);
  }

  /** Business Discovery: cuenta ajena por username; sus `media_url` del CDN caducan. */
  async discoverAccount(account: Account, username: string, limit = 12): Promise<DiscoveredAccount> {
    const cap = Math.min(limit, 100);
    const media: DiscoveredMedia[] = [];
    let profile: DiscoveredAccount | undefined;
    let after = '';
    for (let page = 0; page < 10; page += 1) {
      const pageSize = Math.min(Math.max(cap - media.length, 1), 25);
      const mediaEdge = `media.limit(${pageSize})${after ? `.after(${after})` : ''}{id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,children{media_type,media_url}}`;
      const fields = `business_discovery.username(${username}){username,name,biography,website,profile_picture_url,followers_count,media_count,${mediaEdge}}`;
      const response = await this.discoveryRequest(account, fields);
      const target = response.business_discovery;
      if (!target) throw new PublicationError('Business Discovery returned no account data', { code: 'NOT_FOUND', retryable: false, status: 404 });
      profile ??= {
        username: typeof target.username === 'string' ? target.username : username,
        ...(typeof target.name === 'string' ? { name: target.name } : {}),
        ...(typeof target.biography === 'string' ? { biography: target.biography } : {}),
        ...(typeof target.website === 'string' ? { website: target.website } : {}),
        ...(typeof target.profile_picture_url === 'string' ? { profilePictureUrl: target.profile_picture_url } : {}),
        ...(typeof target.followers_count === 'number' ? { followersCount: target.followers_count } : {}),
        ...(typeof target.media_count === 'number' ? { mediaCount: target.media_count } : {}),
        media: [],
      };
      for (const entry of target.media?.data ?? []) {
        const id = typeof entry.id === 'string' ? entry.id : undefined;
        const permalink = typeof entry.permalink === 'string' ? entry.permalink : undefined;
        if (!id || !permalink) continue;
        const children = Array.isArray((entry.children as { data?: unknown } | undefined)?.data)
          ? ((entry.children as { data: Array<Record<string, unknown>> }).data).map((child) => ({
            ...(typeof child.media_type === 'string' ? { mediaType: child.media_type } : {}),
            ...(typeof child.media_url === 'string' ? { mediaUrl: child.media_url } : {}),
          }))
          : undefined;
        media.push({
          id,
          permalink,
          caption: typeof entry.caption === 'string' ? entry.caption : '',
          ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
          ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
          ...(typeof entry.thumbnail_url === 'string' ? { thumbnailUrl: entry.thumbnail_url } : {}),
          ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
          ...(typeof entry.like_count === 'number' ? { likeCount: entry.like_count } : {}),
          ...(typeof entry.comments_count === 'number' ? { commentsCount: entry.comments_count } : {}),
          ...(children === undefined ? {} : { children }),
        });
      }
      after = target.media?.paging?.cursors?.after ?? '';
      if (!after || media.length >= cap || (target.media?.data ?? []).length === 0) break;
    }
    return { ...(profile as DiscoveredAccount), media: media.slice(0, cap) };
  }

  /** «Invalid user id» (código 110) si el objetivo no es profesional o no existe. */
  private async discoveryRequest(account: Account, fields: string): Promise<GraphResponse> {
    try {
      return await this.request<GraphResponse>(account, `/${account.id}`, { fields });
    } catch (error) {
      if (error instanceof PublicationError && error.code === 'INVALID_REQUEST' && /invalid user id|cannot find|does not exist/i.test(error.message)) {
        throw new PublicationError(`Target account not found or not a Business/Creator account (${error.message})`, { code: 'NOT_FOUND', retryable: false, status: 404, ...(error.subcode === undefined ? {} : { subcode: error.subcode }), ...(error.fbtrace === undefined ? {} : { fbtrace: error.fbtrace }) });
      }
      throw error;
    }
  }

  /** Meta descarga la URL él mismo y responde subcode 2207003 sin contenedor; el fallo es de la conexión, no del fichero. */
  private async createMediaContainer(request: PublishRequest, media: PublishRequest['media'][number], correlationId: string): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.mediaAttempts; attempt += 1) {
      const params = this.mediaParams(request, this.mediaForAttempt(media, attempt), request.type === 'carousel');
      try {
        const container = await this.request<GraphResponse>(request.account, `/${request.account.id}/media`, params, 'POST');
        if (!container.id) throw new PublicationError('Graph did not return a media container id', { code: 'REMOTE_FAILURE', retryable: true });
        appLogger.info('media container created', { correlationId, mediaId: media.id, containerId: container.id, attempt });
        return container.id;
      } catch (error) {
        lastError = error;
        const retryable = error instanceof PublicationError && error.retryable;
        if (!retryable || attempt === this.mediaAttempts) throw error;
        appLogger.warn('media container retry', {
          correlationId,
          mediaId: media.id,
          attempt,
          maxAttempts: this.mediaAttempts,
          ...(error instanceof PublicationError && error.subcode !== undefined ? { subcode: error.subcode } : {}),
          ...(error instanceof Error ? { message: error.message } : {}),
        });
        await this.sleep(this.mediaRetryDelayMs);
      }
    }
    throw lastError;
  }

  private mediaForAttempt(media: PublishRequest['media'][number], attempt: number): PublishRequest['media'][number] {
    if (attempt === 1) return media;
    return { ...media, path: `${media.path}${media.path.includes('?') ? '&' : '?'}r=${attempt}` };
  }

  private mediaParams(request: PublishRequest, media: PublishRequest['media'][number], carouselItem: boolean): Record<string, string> {
    // Un hijo de vídeo va como VIDEO; como IMAGE, Meta publica el carrusel sin él (12-nov).
    const carouselVideo = carouselItem && isVideoMedia(media);
    const params: Record<string, string> = {
      media_type: request.type === 'reel' ? 'REELS' : request.type === 'story' ? 'STORIES' : carouselVideo ? 'VIDEO' : 'IMAGE',
      ...(request.type === 'reel' || carouselVideo ? { video_url: media.path } : { image_url: media.path }),
    };
    if (carouselItem) params.is_carousel_item = 'true';
    if (request.type !== 'carousel') params.caption = request.caption.value;
    // Meta responde «(#100) The param alt_text is not supported for VIDEO».
    this.addCommonParams(params, request, { allowAltText: !carouselVideo, allowUserTags: request.type !== 'carousel', allowCollaborators: request.type === 'photo' || request.type === 'reel', allowLocation: request.type === 'photo', allowShareToFeed: request.type === 'reel' });
    if (request.type === 'reel') {
      const source = media;
      if (source.coverUrl !== undefined) params.cover_url = source.coverUrl;
      if (source.thumbOffset !== undefined) params.thumb_offset = String(source.thumbOffset);
      if (source.audioName !== undefined) params.audio_name = source.audioName;
      if (request.coverUrl !== undefined) params.cover_url = request.coverUrl;
      if (request.thumbOffset !== undefined) params.thumb_offset = String(request.thumbOffset);
      if (request.audioName !== undefined) params.audio_name = request.audioName;
      if (request.audioId !== undefined) {
        // `audio_name` es la etiqueta del audio propio; la biblioteca de Meta va en `audio_configuration`.
        const configuration: Record<string, string | number> = { audio_id: request.audioId };
        if (request.audioVolume !== undefined) configuration.audio_volume = validateAudioVolume('audio_volume', request.audioVolume);
        if (request.videoVolume !== undefined) configuration.video_volume = validateAudioVolume('video_volume', request.videoVolume);
        params.audio_configuration = JSON.stringify(configuration);
      }
      if (request.shareToFeed !== undefined) params.share_to_feed = String(request.shareToFeed);
    }
    return params;
  }

  private addCommonParams(params: Record<string, string>, request: PublishRequest, options: { allowAltText: boolean; allowUserTags: boolean; allowCollaborators: boolean; allowLocation: boolean; allowShareToFeed: boolean }): void {
    if (options.allowAltText && request.altText !== undefined) params.alt_text = request.altText;
    if (options.allowUserTags && request.userTags !== undefined) params.user_tags = JSON.stringify(request.userTags);
    if (options.allowCollaborators && request.collaborators !== undefined) params.collaborators = request.collaborators.join(',');
    if (options.allowLocation && request.locationId !== undefined) params.location_id = request.locationId;
    if (options.allowShareToFeed && request.shareToFeed !== undefined) params.share_to_feed = String(request.shareToFeed);
  }

  private async waitForContainer(account: Account, containerId: string, isVideo: boolean, correlationId: string): Promise<void> {
    if (!containerId) throw new PublicationError('Graph did not return a container id', { code: 'REMOTE_FAILURE', retryable: true });
    const profile = isVideo ? this.videoPolls : this.imagePolls;
    const startedAt = Date.now();
    let interval = profile.intervalMs;
    let polls = 0;
    for (let attempt = 0; attempt < profile.maxAttempts && Date.now() - startedAt <= profile.timeoutMs; attempt += 1) {
      // `status` es el subcódigo del fallo cuando `status_code` es ERROR.
      const result = await this.request<GraphResponse>(account, `/${containerId}`, { fields: 'status_code,status' });
      polls += 1;
      // Polls en debug: un vídeo puede preguntarse decenas de veces; el resumen va en info.
      appLogger.debug('container status', {
        correlationId,
        containerId,
        statusCode: result.status_code ?? 'UNKNOWN',
        ...(result.status === undefined ? {} : { status: result.status }),
        poll: polls,
      });
      if (result.status_code === 'FINISHED') {
        appLogger.info('container ready', { correlationId, containerId, polls, durationMs: Date.now() - startedAt });
        return;
      }
      if (result.status_code === 'ERROR' || result.status_code === 'EXPIRED') {
        const subcode = containerFailureSubcode(result.status);
        throw new PublicationError(
          `Instagram media container failed with ${result.status_code} (${containerFailureDetail(result.status)})`,
          { code: 'INVALID_REQUEST', retryable: false, ...(subcode === undefined ? {} : { subcode }) },
        );
      }
      await this.sleep(interval);
      interval = Math.min(Math.round(interval * 1.5), 15_000);
    }
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    throw new PublicationError(
      `Instagram media container (${isVideo ? 'vídeo' : 'imagen'}) not ready after ${seconds}s; se deja para reintentar`,
      { code: 'REMOTE_FAILURE', retryable: true },
    );
  }

  /** ¿Salió la publicación? Una llamada por intento, solo si `media_publish` falla. */
  private async verifyPublication(
    account: Account,
    caption: string,
    since: number,
    correlationId: string,
  ): Promise<{ outcome: 'published'; mediaId: string } | { outcome: 'absent' } | { outcome: 'unknown' }> {
    const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();
    const wanted = normalize(caption);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await this.sleep(5_000);
      let items: Array<{ id?: string; caption?: string; timestamp?: string }>;
      try {
        const response = await this.request<GraphResponse>(account, `/${account.id}/media`, { fields: 'id,caption,timestamp', limit: '5' });
        items = (response.data ?? []) as Array<{ id?: string; caption?: string; timestamp?: string }>;
      } catch {
        // Sin respuesta de la cuenta no se puede asegurar nada.
        appLogger.warn('publication check failed', { correlationId, attempt: attempt + 1 });
        return { outcome: 'unknown' };
      }
      const match = items.find((item) => {
        if (!item.id || item.caption === undefined) return false;
        if (normalize(item.caption) !== wanted) return false;
        return item.timestamp === undefined || Date.parse(item.timestamp) >= since - 60_000;
      });
      if (match?.id) return { outcome: 'published', mediaId: match.id };
    }
    return { outcome: 'absent' };
  }
}

/** MIME o extensión: la URL puede llevar la query del reintento. */
function isVideoMedia(media: PublishRequest['media'][number]): boolean {
  return media.mimeType?.startsWith('video/') === true || /\.(mp4|mov|m4v)(\?|$)/i.test(media.path);
}
