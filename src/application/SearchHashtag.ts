import type { Account } from '../domain/Account.js';
import { MAX_UNIQUE_HASHTAGS } from '../domain/Hashtags.js';
import { PublicationError, invalidRequestError } from '../domain/PublicationError.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/**
 * Id de un hashtag por su nombre (`GET /ig_hashtag_search`). Buscar (y pedir
 * `top_media`/`recent_media`) consume una de las 30 plazas de 7 días por
 * cuenta, así que cuando Meta rechaza la búsqueda con las plazas llenas se dice
 * con esas palabras y no se reintenta.
 */
export class SearchHashtag {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}

  async execute(projectPath: string, query: string, envFile?: string) {
    // `q` va sin la almohadilla, y quien llama suele escribirla.
    const name = query.trim().replace(/^#+/, '').trim();
    if (!name) throw invalidRequestError('query is required (the hashtag name, without #)');
    const account = await this.resolver.resolve(projectPath, envFile);
    try {
      return await this.gateway.searchHashtag(account, name);
    } catch (error) {
      throw await this.explain(account, name, error);
    }
  }

  /**
   * Meta no documenta un código propio para el límite de 30 hashtags, así que
   * se comprueba con `recently_searched_hashtags`: si la cuenta tiene las 30
   * plazas ocupadas, ese es el motivo y no hay nada que reintentar.
   */
  private async explain(account: Account, name: string, error: unknown): Promise<unknown> {
    if (!(error instanceof PublicationError) || error.code === 'AUTHENTICATION') return error;
    if (error.code === 'PERMISSION') {
      return new PublicationError(
        `Searching hashtags needs the Instagram Public Content Access feature (App Review) and the instagram_basic permission. ${error.message}`,
        { code: 'PERMISSION', retryable: false, status: 403, ...(error.subcode === undefined ? {} : { subcode: error.subcode }) },
      );
    }
    if (error.code !== 'RATE_LIMIT' && error.code !== 'INVALID_REQUEST') return error;
    const used = await this.occupiedSlots(account);
    if (used < MAX_UNIQUE_HASHTAGS) return error;
    return new PublicationError(
      `Instagram rejected the hashtag search for '${name}' and the account already has ${used} of ${MAX_UNIQUE_HASHTAGS} unique hashtags in the last 7 days: no slot is left unless it was already one of them. A slot frees 7 days after the first query of that hashtag, so retrying sooner does not help. Meta said: ${error.message}`,
      { code: 'RATE_LIMIT', retryable: false, ...(error.subcode === undefined ? {} : { subcode: error.subcode }) },
    );
  }

  /** Plazas ocupadas; sin dato (fallo al consultarlo) se deja el error original. */
  private async occupiedSlots(account: Account): Promise<number> {
    try {
      return (await this.gateway.listRecentlySearchedHashtags(account, MAX_UNIQUE_HASHTAGS)).length;
    } catch {
      return 0;
    }
  }
}
