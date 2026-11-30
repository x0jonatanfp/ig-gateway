import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import type { Account } from '../../domain/Account.js';
import { PublicationError, type PublicationErrorCode } from '../../domain/PublicationError.js';
import { appLogger } from '../logging/Logger.js';

export interface GraphErrorBody { error?: { message?: string; code?: number; error_subcode?: number; fbtrace_id?: string; is_transient?: boolean }; }
export interface GraphResponse {
  id?: string;
  username?: string;
  name?: string;
  media_count?: number;
  followers_count?: number;
  biography?: string;
  website?: string;
  // Pieza (`GET /{ig-media-id}`) y sus hijos.
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  shortcode?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
  total_like_count?: number;
  total_comments_count?: number;
  alt_text?: string;
  is_comment_enabled?: boolean;
  // Colaboradores (`GET /{ig-media-id}/collaborators`).
  invite_status?: string;
  // Invitaciones de colaboración (`collaboration_invites`).
  media_owner_username?: string;
  // Audio por id (`GET /{ig-audio-id}`): este endpoint llama `_url` al cover.
  audio_id?: string;
  title?: string;
  display_artist?: string;
  ig_username?: string;
  audio_type?: string;
  duration_in_ms?: number;
  download_url?: string;
  on_platform_audio_preview_link?: string;
  cover_artwork_thumbnail_url?: string;
  cover_artwork_thumbnail_uri?: string;
  is_ads_eligible?: boolean;
  /** Insights con desglose: `total_value.breakdowns[]` (typed en GraphInsights). */
  total_value?: Record<string, unknown>;
  status_code?: string;
  /** Con `status_code` en `ERROR`, Meta pone aquí el subcódigo del fallo. */
  status?: string | number;
  quota_usage?: number;
  config?: { quota_total?: number; quota_duration?: number };
  comments?: { data?: Comment[] };
  data?: Array<Record<string, unknown>>;
  audio?: Array<Record<string, unknown>>;
  paging?: { next?: string; cursors?: { after?: string } };
  business_discovery?: Record<string, unknown> & { media?: { data?: Array<Record<string, unknown>>; paging?: { cursors?: { after?: string } } } };
  /** Menciones expandidas en el nodo de la cuenta (`fields=mentioned_media…`). */
  mentioned_media?: Record<string, unknown>;
  mentioned_comment?: Record<string, unknown>;
  success?: boolean;
  deleted_id?: string;
}

export type RequestMethod = 'GET' | 'POST' | 'DELETE';

/**
 * Petición suelta a la Graph API, tal y como la reciben los módulos que no
 * viven dentro de `GraphClient` (menciones y hashtags).
 */
export type GraphRequest = <T extends GraphResponse>(account: Account, path: string, params: Record<string, string>, method?: RequestMethod) => Promise<T>;

export interface GraphTransportOptions {
  version?: string;
  fetcher?: typeof fetch;
  maxCallsPerMinute?: number;
  now?: () => number;
  callsLogPath?: string;
  baseUrl?: string;
  sleep?: (milliseconds: number) => Promise<void>;
}

/**
 * Salida única a la Graph API: construye la URL con el token, aplica el freno
 * de llamadas, mantiene el contador compartido y traduce los errores de Meta.
 * `GraphClient` compone las operaciones sobre esto.
 */
export class GraphTransport {
  private readonly baseUrl: string;
  readonly version: string;
  private readonly fetcher: typeof fetch;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly maxCallsPerMinute: number;
  private readonly now: () => number;
  /** Marcas de tiempo de las llamadas a Meta (ventana móvil de 1 minuto). */
  private readonly callTimes: number[] = [];
  /** Ruta del registro compartido de llamadas; sin ella solo se cuenta en memoria. */
  private readonly callsLogPath?: string;
  private callsSinceCompaction = 0;
  /** Llamadas de este proceso aún no confirmadas en el registro compartido. */
  private readonly pendingCalls: number[] = [];

  constructor(options: GraphTransportOptions = {}) {
    this.version = options.version ?? process.env.IG_GRAPH_VERSION ?? 'v27.0';
    // Un solo flujo: Instagram API con Facebook Login (token de Página). Es el
    // único donde existen Business Discovery y el resto de lecturas de terceros.
    this.baseUrl = options.baseUrl ?? 'https://graph.facebook.com';
    this.fetcher = options.fetcher ?? fetch;
    // Freno suave: si se pasa el tope, se espera en vez de fallar. Una
    // publicación normal gasta ~3 llamadas, así que 30/min no se nota nunca.
    this.maxCallsPerMinute = options.maxCallsPerMinute ?? Number(process.env.IG_MAX_CALLS_PER_MINUTE ?? 30);
    this.now = options.now ?? Date.now;
    // Registro compartido de llamadas: el CLI arranca un proceso por ejecución,
    // así que un contador solo en memoria mentiría entre ejecuciones. Solo se
    // escribe si hay ruta configurada (los tests y las pruebas no lo tocan).
    const callsLogPath = options.callsLogPath ?? process.env.IG_CALLS_LOG;
    if (callsLogPath !== undefined) this.callsLogPath = callsLogPath;
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
  }

  /** Llamadas hechas a Meta en el último minuto (para diagnosticar el cupo). */
  getCallStats(): { callsLastHour: number; callsLastMinute: number; maxCallsPerMinute: number } {
    const now = this.now();
    const persisted = this.readPersistedCalls();
    const inWindow = (times: readonly number[], windowMs: number): number => times.filter((at) => now - at < windowMs && at <= now).length;
    // Si el registro no se puede leer, se cuenta solo este proceso.
    const times = persisted === null ? this.callTimes : [...persisted, ...this.pendingCalls];
    return {
      callsLastHour: inWindow(times, 60 * 60_000),
      callsLastMinute: inWindow(times, 60_000),
      maxCallsPerMinute: this.maxCallsPerMinute,
    };
  }

  async request<T extends GraphResponse>(account: Account, path: string, params: Record<string, string>, method: RequestMethod = 'GET'): Promise<T> {
    await this.reserveCall();
    const url = new URL(`/${this.version}${path}`, this.baseUrl);
    const body = new URLSearchParams({ ...params, access_token: account.accessToken });
    // GET y DELETE llevan los parámetros en la query con el token en Bearer;
    // POST los manda en el formulario, como espera la Graph API.
    if (method !== 'POST') for (const [key, value] of body) url.searchParams.set(key, value);
    let response: Response;
    try {
      response = await this.fetcher(url, method === 'POST'
        ? { method, body }
        : { method, headers: { Authorization: `Bearer ${account.accessToken}` } });
    } catch (cause) {
      throw new PublicationError('Instagram Graph request failed before receiving a response', { code: 'REMOTE_FAILURE', retryable: true, cause });
    }
    let payload: T & GraphErrorBody;
    try {
      payload = await response.json() as T & GraphErrorBody;
    } catch (cause) {
      throw new PublicationError('Instagram Graph returned invalid JSON', { code: 'REMOTE_FAILURE', retryable: response.status >= 500, status: response.status, cause });
    }
    if (!response.ok || payload.error) throw this.mapError(response.status, payload.error);
    return payload;
  }

  /** Timestamps de llamadas del registro compartido (null si no se puede leer). */
  private readPersistedCalls(): number[] | null {
    if (this.callsLogPath === undefined) return null;
    try {
      return readFileSync(this.callsLogPath, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(Number)
        .filter((value) => Number.isFinite(value));
    } catch {
      return null;
    }
  }

  private persistCall(at: number): void {
    if (this.callsLogPath === undefined) return;
    this.callsSinceCompaction += 1;
    this.pendingCalls.push(at);
    void appendFile(this.callsLogPath, `${at}\n`, 'utf8')
      .then(() => {
        const index = this.pendingCalls.indexOf(at);
        if (index >= 0) this.pendingCalls.splice(index, 1);
        if (this.callsSinceCompaction >= 1_000) {
          this.callsSinceCompaction = 0;
          return this.compactCallsLog();
        }
        return undefined;
      })
      .catch(() => undefined);
  }

  /** El registro no debe crecer sin fin: se deja solo la última hora. */
  private async compactCallsLog(): Promise<void> {
    if (this.callsLogPath === undefined) return;
    try {
      const cutoff = this.now() - 60 * 60_000;
      const keep = ((await readFile(this.callsLogPath, 'utf8')).split('\n'))
        .filter(Boolean)
        .map(Number)
        .filter((value) => Number.isFinite(value) && value >= cutoff);
      await writeFile(this.callsLogPath, keep.length > 0 ? `${keep.join('\n')}\n` : '', 'utf8');
    } catch {
      // El registro es diagnóstico: nunca debe romper una publicación.
    }
  }

  /**
   * Freno suave: si en el último minuto ya se han hecho `maxCallsPerMinute`
   * llamadas, espera a que la ventana se abra. Nunca falla por esto.
   */
  private async reserveCall(): Promise<void> {
    const prune = (): void => {
      const now = this.now();
      while (this.callTimes.length > 0 && now - (this.callTimes[0] ?? 0) >= 60_000) this.callTimes.shift();
    };
    prune();
    if (this.callTimes.length >= this.maxCallsPerMinute) {
      const oldest = this.callTimes[0] ?? this.now();
      // Tope de 20 s para no agotar los timeouts de quien llama (habitualmente 30 s).
      const waitMs = Math.min(20_000, Math.max(0, oldest + 60_000 - this.now()));
      if (waitMs > 0) {
        appLogger.warn('call throttle', { maxCallsPerMinute: this.maxCallsPerMinute, waitMs });
        await this.sleep(waitMs);
      }
      prune();
    }
    this.callTimes.push(this.now());
    this.persistCall(this.now());
  }

  private mapError(status: number, error?: GraphErrorBody['error']): PublicationError {
    const code = error?.code;
    const subcode = error?.error_subcode;
    const message = error?.message ?? 'Instagram Graph request failed';
    let mapped: PublicationErrorCode = 'UNKNOWN';
    let retryable = status >= 500;
    if (code === 190) mapped = 'AUTHENTICATION';
    else if (code === 10 || code === 200 || message.toLowerCase().includes('does not have permission')) { mapped = 'PERMISSION'; retryable = false; }
    else if (subcode === 9007 || subcode === 9004) { mapped = 'RATE_LIMIT'; retryable = true; }
    else if (code === 4 || code === 17 || code === 613) { mapped = 'RATE_LIMIT'; retryable = true; }
    else if (subcode === 2207109 || subcode === 2207081) { mapped = 'INVALID_REQUEST'; retryable = false; }
    else if (message.toLowerCase().includes('scheduled_publish_time')) { mapped = 'INVALID_REQUEST'; retryable = false; }
    // Meta contesta "Timeout" (subcodigo 2207003) cuando se le atraganta
    // descargar o procesar el medio. Es transitorio por definicion, pero caia en
    // el `status === 400` de abajo y se marcaba como permanente: el 14-sep-2026
    // dejo la cronica del storyteller sin publicar y sin un solo reintento.
    else if (subcode === 2207003 || message.toLowerCase().includes('timeout')) { mapped = 'REMOTE_FAILURE'; retryable = true; }
    else if (status === 400) mapped = 'INVALID_REQUEST';
    // `is_transient` lo manda Meta: si dice que es transitorio, se reintenta
    // (salvo autenticacion y permisos, donde reintentar no aporta nada).
    if (error?.is_transient === true && mapped !== 'AUTHENTICATION' && mapped !== 'PERMISSION') retryable = true;
    return new PublicationError(message, { code: mapped, ...(subcode === undefined ? {} : { subcode }), ...(error?.fbtrace_id === undefined ? {} : { fbtrace: error.fbtrace_id }), retryable, status });
  }
}
