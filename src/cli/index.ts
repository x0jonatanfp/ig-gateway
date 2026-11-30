#!/usr/bin/env node
import { GraphClient, DiskMediaStaging, EnvAccountResolver, installEnvFile, JsonlPublicationLog } from '../infrastructure/index.js';
import { CheckAccount, DeleteMedia, DiscoverAccount, GetActiveHours, GetAudio, GetHashtag, GetInsights, GetMedia, GetMentionedComment, GetMentionedMedia, GetQuota, ListCollaborationInvites, ListCollaborativeMedia, ListCollaborators, ListHashtagMedia, ListLiveMedia, ListMedia, ListMediaChildren, ListRecentlySearchedHashtags, ListReplies, ListStories, ListTags, ModerateComment, PublishMedia, PublishStory, ReplyToComment, ReplyToMention, RespondToCollaborationInvite, SearchAudio, SearchHashtag, SetLike, SweepStaging } from '../application/index.js';
import { appLogger } from '../infrastructure/logging/Logger.js';
import { PublicationError } from '../domain/PublicationError.js';
import { toPublicAccount } from '../domain/Account.js';
import type { HashtagFeed } from '../domain/Hashtags.js';
import type { UserTag } from '../domain/MediaItem.js';

// La configuración del propio gateway (PORT, IG_MEDIA_BASE_URL, IG_STAGING_DIR,
// IG_GATEWAY_TOKEN) vive fuera del repo. El lanzador se la inyecta al servidor
// HTTP; el CLI la carga del `.env` de la instalación (o de `IG_GATEWAY_ENV`)
// para poder ejecutarse desde cualquier directorio.
for (const candidate of [process.env.IG_GATEWAY_ENV, installEnvFile(import.meta.url)]) {
  if (!candidate) continue;
  try { process.loadEnvFile(candidate); } catch { /* sin fichero: se usan los defaults */ }
}

const args = process.argv.slice(2);
const command = args[0];
const json = args.includes('--json');
const get = (name: string): string | undefined => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
const has = (name: string): boolean => args.includes(name);
const required = (name: string): string => { const value = get(name); if (!value) throw new PublicationError(`${name} is required`, { code: 'INVALID_REQUEST', retryable: false, status: 2 }); return value; };
const dependencies = () => ({ gateway: new GraphClient({ dryRun: has('--dry-run') }), staging: new DiskMediaStaging(), resolver: new EnvAccountResolver(), log: new JsonlPublicationLog() });
const list = (name: string): string[] => args.flatMap((arg, index) => arg === name && args[index + 1] ? [args[index + 1] as string] : []);

async function main(): Promise<unknown> {
  const d = dependencies();
  switch (command) {
    case 'publish': {
      const media = list('--media').map((path) => ({ path }));
      if (media.length === 0) throw new PublicationError('--media is required', { code: 'INVALID_REQUEST', retryable: false, status: 2 });
      const userTagsRaw = get('--user-tags');
      const userTags = userTagsRaw ? JSON.parse(userTagsRaw) as UserTag[] : undefined;
      const collaborators = list('--collaborators');
      const input = { projectPath: required('--project'), media, caption: get('--caption') ?? '', type: (get('--type') ?? 'photo') as 'photo' | 'carousel' | 'reel' | 'story', ...(get('--idempotency-key') === undefined ? {} : { idempotencyKey: get('--idempotency-key') }), ...(get('--env-file') === undefined ? {} : { envFile: get('--env-file') }), ...(has('--dry-run') ? { dryRun: true } : {}), ...(get('--alt-text') === undefined ? {} : { altText: get('--alt-text') }), ...(userTags === undefined ? {} : { userTags }), ...(collaborators.length === 0 ? {} : { collaborators }), ...(get('--location-id') === undefined ? {} : { locationId: get('--location-id') }), ...(get('--share-to-feed') === undefined ? {} : { shareToFeed: get('--share-to-feed') !== 'false' }), ...(get('--cover-url') === undefined ? {} : { coverUrl: get('--cover-url') }), ...(get('--thumb-offset') === undefined ? {} : { thumbOffset: Number(get('--thumb-offset')) }), ...(get('--audio-name') === undefined ? {} : { audioName: get('--audio-name') }) };
      return input.type === 'story' ? new PublishStory(d.gateway, d.staging, d.resolver, d.log, { logger: appLogger }).execute(input) : new PublishMedia(d.gateway, d.staging, d.resolver, d.log, { logger: appLogger }).execute(input);
    }
    case 'check': {
      const { account, calls } = await new CheckAccount(d.gateway, d.resolver).execute(required('--project'), get('--env-file'));
      return { ...toPublicAccount(account), calls };
    }
    case 'quota': return new GetQuota(d.gateway, d.resolver).execute(required('--project'), get('--env-file'));
    case 'media': {
      // `--id` lee una pieza; con `--children`, sus hijos de carrusel. Sin `--id`, la lista de siempre.
      const id = get('--id');
      if (id === undefined) return new ListMedia(d.gateway, d.resolver).execute(required('--project'), get('--env-file'), get('--limit') === undefined ? undefined : Number(get('--limit')));
      return has('--children')
        ? new ListMediaChildren(d.gateway, d.resolver).execute(required('--project'), id, get('--env-file'))
        : new GetMedia(d.gateway, d.resolver).execute(required('--project'), id, get('--env-file'));
    }
    case 'discover': return new DiscoverAccount(d.gateway, d.resolver).execute(get('--account') === undefined ? required('--project') : (get('--project') ?? ''), required('--username'), get('--env-file'), get('--limit') === undefined ? undefined : Number(get('--limit')), get('--account'));
    case 'comments': return new ModerateComment(d.gateway, d.resolver).execute(required('--project'), required('--media'), get('--reply') ? 'reply' : 'list', get('--reply'), get('--env-file'));
    case 'delete-media': return new DeleteMedia(d.gateway, d.resolver, d.log).execute(required('--project'), required('--media'), get('--env-file'));
    case 'stories': return new ListStories(d.gateway, d.resolver).execute(required('--project'), get('--env-file'), get('--limit') === undefined ? undefined : Number(get('--limit')));
    case 'replies': {
      const comment = required('--comment');
      const text = get('--text');
      return text === undefined
        ? new ListReplies(d.gateway, d.resolver).execute(required('--project'), comment, get('--env-file'))
        : new ReplyToComment(d.gateway, d.resolver).execute(required('--project'), comment, text, get('--env-file'));
    }
    case 'tags': return new ListTags(d.gateway, d.resolver).execute(required('--project'), get('--env-file'), get('--limit') === undefined ? undefined : Number(get('--limit')));
    case 'mentions': {
      // `--text` responde; con `--comment` se lee el comentario mencionado y sin él, la pieza.
      const text = get('--text');
      const comment = get('--comment');
      if (text !== undefined) return new ReplyToMention(d.gateway, d.resolver).execute(required('--project'), required('--media'), text, comment, get('--env-file'));
      if (comment !== undefined) return new GetMentionedComment(d.gateway, d.resolver).execute(required('--project'), comment, get('--env-file'));
      return new GetMentionedMedia(d.gateway, d.resolver).execute(required('--project'), required('--media'), get('--env-file'));
    }
    case 'hashtag': {
      const search = get('--search');
      if (search !== undefined) return new SearchHashtag(d.gateway, d.resolver).execute(required('--project'), search, get('--env-file'));
      const limit = get('--limit') === undefined ? undefined : Number(get('--limit'));
      if (has('--recently-searched')) return new ListRecentlySearchedHashtags(d.gateway, d.resolver).execute(required('--project'), get('--env-file'), limit);
      const id = required('--id');
      const feed = get('--feed');
      return feed === undefined
        ? new GetHashtag(d.gateway, d.resolver).execute(required('--project'), id, get('--env-file'))
        : new ListHashtagMedia(d.gateway, d.resolver).execute(required('--project'), id, feed as HashtagFeed, get('--env-file'), limit);
    }
    case 'insights': {
      // Con `--media`, la pieza; sin él, la cuenta. Métricas, periodo y desglose son opcionales.
      const metricType = get('--metric-type');
      if (metricType !== undefined && metricType !== 'time_series' && metricType !== 'total_value') {
        throw new PublicationError('--metric-type must be time_series or total_value', { code: 'INVALID_REQUEST', retryable: false, status: 2 });
      }
      return new GetInsights(d.gateway, d.resolver).execute(required('--project'), get('--media'), get('--env-file'), {
        ...(get('--metrics') === undefined ? {} : { metrics: get('--metrics') as string }),
        ...(get('--period') === undefined ? {} : { period: get('--period') as string }),
        ...(get('--breakdown') === undefined ? {} : { breakdown: get('--breakdown') as string }),
        ...(metricType === undefined ? {} : { metricType }),
        ...(get('--timeframe') === undefined ? {} : { timeframe: get('--timeframe') as string }),
      });
    }
    case 'active-hours': return new GetActiveHours(d.gateway, d.resolver).execute(required('--project'), get('--timezone'), get('--env-file'));
    case 'live-media': return new ListLiveMedia(d.gateway, d.resolver).execute(required('--project'), get('--env-file'), get('--limit') === undefined ? undefined : Number(get('--limit')));
    case 'audio': {
      // `--id` lee un audio concreto de la biblioteca; sin él, busca por palabras.
      const id = get('--id');
      if (id !== undefined) return new GetAudio(d.gateway, d.resolver).execute(required('--project'), id, get('--env-file'));
      return new SearchAudio(d.gateway, d.resolver).execute(required('--project'), get('--type') ?? 'music', get('--query'), get('--limit') === undefined ? undefined : Number(get('--limit')), get('--env-file'));
    }
    case 'like': {
      // `--unlike` quita el like; `--media` y `--comment` son excluyentes.
      return new SetLike(d.gateway, d.resolver).execute(required('--project'), get('--media'), get('--comment'), !has('--unlike'), get('--env-file'));
    }
    case 'collaboration': {
      const project = required('--project');
      const limit = get('--limit') === undefined ? undefined : Number(get('--limit'));
      const collaborators = get('--collaborators');
      if (collaborators !== undefined) return new ListCollaborators(d.gateway, d.resolver).execute(project, collaborators, get('--env-file'));
      const accept = get('--accept');
      if (accept !== undefined) return new RespondToCollaborationInvite(d.gateway, d.resolver).execute(project, accept, true, get('--env-file'));
      const reject = get('--reject');
      if (reject !== undefined) return new RespondToCollaborationInvite(d.gateway, d.resolver).execute(project, reject, false, get('--env-file'));
      if (has('--media')) return new ListCollaborativeMedia(d.gateway, d.resolver).execute(project, get('--env-file'), limit);
      if (has('--invites')) return new ListCollaborationInvites(d.gateway, d.resolver).execute(project, get('--env-file'), limit);
      throw new PublicationError('collaboration needs --invites, --accept <media>, --reject <media>, --media or --collaborators <media>', { code: 'INVALID_REQUEST', retryable: false, status: 2 });
    }
    case 'sweep': return new SweepStaging(d.staging).execute(Number(process.env.IG_STAGING_TTL_HOURS ?? 24) * 60 * 60 * 1000);
    default: throw new PublicationError('Usage: publish|check|quota|media|discover|comments|delete-media|stories|replies|tags|mentions|hashtag|insights|active-hours|live-media|audio|like|collaboration|sweep', { code: 'INVALID_REQUEST', retryable: false, status: 2 });
  }
}

/** Nunca deja salir un token por stdout: quita accessToken y aplana sets. */
function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value instanceof Set) return [...value].map(sanitize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => key !== 'accessToken')
        .map(([key, entry]) => [key, sanitize(entry)]),
    );
  }
  return value;
}

void main().then((result) => { const safe = sanitize(result); process.stdout.write(`${json ? JSON.stringify(safe) : `${JSON.stringify(safe, null, 2)}\n`}`); }).catch((error: unknown) => { const e = error instanceof PublicationError ? error : new PublicationError('Unexpected error', { code: 'UNKNOWN', retryable: false, status: 1, cause: error }); const output = { error: e.message, code: e.code, retryable: e.retryable, ...(e.subcode === undefined ? {} : { subcode: e.subcode }), ...(e.fbtrace === undefined ? {} : { fbtrace: e.fbtrace }) }; process.stderr.write(`${json ? JSON.stringify(output) : `${e.message}\n`}`); process.exitCode = e.status && e.status >= 2 && e.status <= 125 ? e.status : 1; });
