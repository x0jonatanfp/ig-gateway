import type { InsightsQuery, InsightMetricType } from '../domain/Insights.js';
import { parseInsightMetrics, validateAccountInsights, validateMediaInsights } from '../domain/Insights.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

/** Consulta de insights tal y como llega del HTTP, el CLI o el MCP. */
export interface InsightsInput {
  /** Lista separada por comas o ya troceada. Sin ella, las métricas de siempre. */
  metrics?: string | readonly string[];
  period?: string;
  breakdown?: string;
  metricType?: InsightMetricType;
  timeframe?: string;
}

const text = (value?: string): string | undefined => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
};

/**
 * Métricas de una pieza (o de la cuenta si no se pasa `mediaId`). Sin consulta,
 * el contrato es el de siempre. Con métricas, se validan contra la tabla que
 * documenta Meta para ese tipo de pieza; para saber el tipo se pregunta la pieza
 * primero, una llamada extra que el camino por defecto no paga.
 */
export class GetInsights {
  constructor(private readonly gateway: InstagramGatewayPort, private readonly resolver: AccountResolverPort) {}
  async execute(projectPath: string, mediaId?: string, envFile?: string, input: InsightsInput = {}) {
    const id = mediaId?.trim() ?? '';
    const metrics = parseInsightMetrics(input.metrics);
    const period = text(input.period);
    const breakdown = text(input.breakdown);
    const timeframe = text(input.timeframe);
    const query: InsightsQuery = {
      ...(metrics === undefined ? {} : { metrics }),
      ...(period === undefined ? {} : { period }),
      ...(breakdown === undefined ? {} : { breakdown }),
      ...(input.metricType === undefined ? {} : { metricType: input.metricType }),
      ...(timeframe === undefined ? {} : { timeframe }),
    };
    const account = await this.resolver.resolve(projectPath, envFile);
    if (id === '') {
      validateAccountInsights(query);
      return this.gateway.getInsights(account, undefined, query);
    }
    if (query.metrics === undefined) {
      validateMediaInsights(query);
    } else {
      const media = await this.gateway.getMedia(account, id);
      validateMediaInsights(query, media.mediaProductType);
    }
    return this.gateway.getInsights(account, id, query);
  }
}
