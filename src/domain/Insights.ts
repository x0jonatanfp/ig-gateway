import { invalidRequestError } from './PublicationError.js';

/**
 * Métricas de insights configurables. Meta documenta una tabla distinta por
 * `media_product_type` (pieza) y otra para la cuenta; pedir una métrica que no
 * está en la tabla de ese tipo vuelve como error opaco, así que se valida aquí
 * antes de gastar la llamada.
 */

/** Tipos de pieza con tabla propia de métricas documentadas. */
export type InsightMediaType = 'FEED' | 'REELS' | 'STORY';

export type InsightMetricType = 'time_series' | 'total_value';

/** Consulta de insights: sin nada, el contrato por defecto de siempre. */
export interface InsightsQuery {
  metrics?: readonly string[];
  period?: string;
  breakdown?: string;
  metricType?: InsightMetricType;
  timeframe?: string;
}

/**
 * Métricas documentadas de una pieza. `period` no se elige: Meta devuelve
 * siempre `lifetime` en una pieza, y las de historia solo existen 24 h.
 */
export const MEDIA_INSIGHT_METRICS: Record<InsightMediaType, readonly string[]> = {
  FEED: [
    'comments',
    'facebook_views',
    'follows',
    'impressions',
    'likes',
    'profile_activity',
    'profile_visits',
    'reach',
    'reposts',
    'saved',
    'shares',
    'total_comments',
    'total_interactions',
    'total_likes',
    'total_views',
    'views',
  ],
  REELS: [
    'comments',
    'crossposted_views',
    'facebook_views',
    'ig_reels_avg_watch_time',
    'ig_reels_video_view_total_time',
    'likes',
    'reach',
    'reels_skip_rate',
    'reposts',
    'saved',
    'shares',
    'total_comments',
    'total_interactions',
    'total_likes',
    'total_views',
    'views',
  ],
  STORY: [
    'facebook_views',
    'follows',
    'impressions',
    'link_clicks',
    'navigation',
    'profile_activity',
    'profile_visits',
    'reach',
    'replies',
    'reposts',
    'shares',
    'total_interactions',
    'total_views',
    'views',
  ],
};

/** Desgloses documentados de una pieza; cada uno vale solo con su métrica. */
export const MEDIA_INSIGHT_BREAKDOWNS: Record<string, readonly string[]> = {
  navigation: ['story_navigation_action_type'],
  profile_activity: ['action_type'],
};

/**
 * Métricas documentadas de la cuenta con el periodo que exige cada una y los
 * desgloses que admite. `online_followers` va con `lifetime` y `follower_count`
 * con `day`, como ya usaba el gateway.
 */
export const ACCOUNT_INSIGHT_METRICS: Record<string, { period: string; breakdowns: readonly string[] }> = {
  accounts_engaged: { period: 'day', breakdowns: [] },
  comments: { period: 'day', breakdowns: ['media_product_type'] },
  engaged_audience_demographics: { period: 'lifetime', breakdowns: ['age', 'city', 'country', 'gender'] },
  follower_count: { period: 'day', breakdowns: [] },
  follower_demographics: { period: 'lifetime', breakdowns: ['age', 'city', 'country', 'gender'] },
  follows_and_unfollows: { period: 'day', breakdowns: ['follow_type'] },
  impressions: { period: 'day', breakdowns: [] },
  likes: { period: 'day', breakdowns: ['media_product_type'] },
  online_followers: { period: 'lifetime', breakdowns: [] },
  profile_links_taps: { period: 'day', breakdowns: ['contact_button_type'] },
  profile_views: { period: 'day', breakdowns: [] },
  reach: { period: 'day', breakdowns: ['follow_type', 'media_product_type'] },
  replies: { period: 'day', breakdowns: [] },
  reposts: { period: 'day', breakdowns: [] },
  saves: { period: 'day', breakdowns: ['media_product_type'] },
  shares: { period: 'day', breakdowns: ['media_product_type'] },
  total_interactions: { period: 'day', breakdowns: ['media_product_type'] },
  views: { period: 'day', breakdowns: ['follow_type', 'media_product_type'] },
};

export const ACCOUNT_INSIGHT_PERIODS: readonly string[] = ['day', 'week', 'days_28', 'month', 'lifetime', 'total_over_range'];
export const ACCOUNT_INSIGHT_METRIC_TYPES: readonly InsightMetricType[] = ['total_value', 'time_series'];
/** Meta retiró `last_14_days`, `last_30_days`, `last_90_days` y `prev_month` en v20.0. */
export const ACCOUNT_INSIGHT_TIMEFRAMES: readonly string[] = ['this_month', 'this_week'];

/** Sin métricas, el gateway pide lo de siempre: no cambia el contrato actual. */
export const DEFAULT_MEDIA_INSIGHT_METRICS: readonly string[] = ['comments', 'likes', 'reach', 'views', 'total_interactions'];
export const DEFAULT_ACCOUNT_INSIGHT_METRICS: readonly string[] = ['reach', 'profile_views'];

/**
 * Acepta `reach,likes` (HTTP y CLI) o una lista ya separada (MCP). Vacío o solo
 * comas es un error de quien llama, no una petición sin métricas.
 */
export function parseInsightMetrics(raw: string | readonly string[] | undefined): readonly string[] | undefined {
  if (raw === undefined) return undefined;
  const parts = (typeof raw === 'string' ? raw.split(',') : [...raw])
    .map((metric) => metric.trim())
    .filter((metric) => metric !== '');
  if (parts.length === 0) throw invalidRequestError('metrics cannot be empty: pass a comma-separated list of documented metrics');
  return parts;
}

/** Métricas que se pueden pedir para ese tipo de pieza (todas si el tipo no está en la tabla). */
export function documentedMediaMetrics(mediaProductType?: string): readonly string[] {
  const type = mediaProductType?.toUpperCase();
  if (type === 'FEED' || type === 'REELS' || type === 'STORY') return MEDIA_INSIGHT_METRICS[type];
  return [...new Set(Object.values(MEDIA_INSIGHT_METRICS).flat())];
}

/** Valida una consulta de insights de una pieza. */
export function validateMediaInsights(query: InsightsQuery, mediaProductType?: string): void {
  const allowed = documentedMediaMetrics(mediaProductType);
  const unknown = (query.metrics ?? []).filter((metric) => !allowed.includes(metric));
  if (unknown.length > 0) {
    const kind = mediaProductType === undefined ? 'media' : `${mediaProductType} media`;
    throw invalidRequestError(`media insights (${kind}) do not include: ${unknown.join(', ')}. Documented: ${allowed.join(', ')}`);
  }
  // Meta ignora el periodo en una pieza y responde siempre lifetime.
  if (query.period !== undefined && query.period !== 'lifetime') {
    throw invalidRequestError('media insights are always lifetime: Meta does not accept another period on a piece');
  }
  const metrics = query.metrics ?? DEFAULT_MEDIA_INSIGHT_METRICS;
  if (query.breakdown !== undefined && !metrics.some((metric) => (MEDIA_INSIGHT_BREAKDOWNS[metric] ?? []).includes(query.breakdown as string))) {
    const pairs = Object.entries(MEDIA_INSIGHT_BREAKDOWNS).map(([metric, values]) => `${metric} (${values.join(', ')})`);
    throw invalidRequestError(`breakdown '${query.breakdown}' is not documented for ${metrics.join(', ')}. Media breakdowns: ${pairs.join('; ')}`);
  }
  if (query.metricType !== undefined && !ACCOUNT_INSIGHT_METRIC_TYPES.includes(query.metricType)) {
    throw invalidRequestError(`metric_type must be ${ACCOUNT_INSIGHT_METRIC_TYPES.join(' or ')}`);
  }
}

/** Valida una consulta de insights de la cuenta. */
export function validateAccountInsights(query: InsightsQuery): void {
  const metrics = query.metrics ?? DEFAULT_ACCOUNT_INSIGHT_METRICS;
  const unknown = metrics.filter((metric) => ACCOUNT_INSIGHT_METRICS[metric] === undefined);
  if (unknown.length > 0) {
    throw invalidRequestError(`account insights do not include: ${unknown.join(', ')}. Documented: ${Object.keys(ACCOUNT_INSIGHT_METRICS).join(', ')}`);
  }
  const period = query.period ?? 'day';
  if (!ACCOUNT_INSIGHT_PERIODS.includes(period)) {
    throw invalidRequestError(`period must be one of ${ACCOUNT_INSIGHT_PERIODS.join(', ')}`);
  }
  const lifetimeOnly = metrics.filter((metric) => ACCOUNT_INSIGHT_METRICS[metric]?.period === 'lifetime');
  if (lifetimeOnly.length > 0 && period !== 'lifetime') {
    throw invalidRequestError(`${lifetimeOnly.join(', ')} needs period=lifetime`);
  }
  if (query.metricType !== undefined && !ACCOUNT_INSIGHT_METRIC_TYPES.includes(query.metricType)) {
    throw invalidRequestError(`metric_type must be ${ACCOUNT_INSIGHT_METRIC_TYPES.join(' or ')}`);
  }
  if (query.breakdown !== undefined) {
    const supported = metrics.some((metric) => (ACCOUNT_INSIGHT_METRICS[metric]?.breakdowns ?? []).includes(query.breakdown as string));
    if (!supported) {
      const documented = [...new Set(metrics.flatMap((metric) => ACCOUNT_INSIGHT_METRICS[metric]?.breakdowns ?? []))];
      throw invalidRequestError(
        documented.length === 0
          ? `${metrics.join(', ')} do not accept a breakdown`
          : `breakdown '${query.breakdown}' is not documented for ${metrics.join(', ')}. Accepted: ${documented.join(', ')}`,
      );
    }
    // Meta solo devuelve los desgloses con los totales.
    if (query.metricType === 'time_series') throw invalidRequestError('a breakdown needs metric_type=total_value');
  }
  if (query.timeframe !== undefined && !ACCOUNT_INSIGHT_TIMEFRAMES.includes(query.timeframe)) {
    throw invalidRequestError(`timeframe must be one of ${ACCOUNT_INSIGHT_TIMEFRAMES.join(', ')}`);
  }
  const demographic = metrics.some((metric) => (ACCOUNT_INSIGHT_METRICS[metric]?.breakdowns ?? []).includes('age'));
  if (demographic && query.timeframe === undefined) {
    throw invalidRequestError('demographic metrics need timeframe (this_month or this_week)');
  }
}
