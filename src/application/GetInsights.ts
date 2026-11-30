import type { InsightsQuery, InsightMetricType } from '../domain/Insights.js';
import { parseInsightMetrics, validateAccountInsights, validateMediaInsights } from '../domain/Insights.js';
import type { AccountResolverPort, InstagramGatewayPort } from '../domain/ports.js';

export interface InsightsInput {
  /** Lista separada por comas o ya troceada. */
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

/** Con métricas se pregunta antes el tipo de pieza: una llamada extra que el camino por defecto no paga. */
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
