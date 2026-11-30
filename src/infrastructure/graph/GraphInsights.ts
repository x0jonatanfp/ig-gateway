import type { Account } from '../../domain/Account.js';
import {
  DEFAULT_ACCOUNT_INSIGHT_METRICS,
  DEFAULT_MEDIA_INSIGHT_METRICS,
  type InsightsQuery,
} from '../../domain/Insights.js';
import type { Insight } from '../../domain/ports.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

type RawInsight = Record<string, unknown>;

/** Valores por día (`values`) o total único (`total_value`), que es lo que usa la cuenta. */
function valuesOf(entry: RawInsight): readonly { value: number; endTime?: string }[] {
  if (Array.isArray(entry.values)) {
    return (entry.values as Array<{ value?: number; end_time?: string }>).map((item) => ({
      value: item.value ?? 0,
      ...(item.end_time === undefined ? {} : { endTime: item.end_time }),
    }));
  }
  const total = entry.total_value as { value?: number } | undefined;
  return total?.value === undefined ? [] : [{ value: total.value }];
}

/** Desgloses de `total_value`, que Meta solo devuelve con `metric_type=total_value`. */
function breakdownOf(entry: RawInsight): Insight['breakdown'] | undefined {
  const breakdowns = (entry.total_value as { breakdowns?: unknown } | undefined)?.breakdowns;
  if (!Array.isArray(breakdowns) || breakdowns.length === 0) return undefined;
  const first = breakdowns[0] as { dimension_keys?: unknown; results?: unknown };
  const dimensionKeys = Array.isArray(first.dimension_keys)
    ? (first.dimension_keys as unknown[]).filter((key): key is string => typeof key === 'string')
    : [];
  const results = Array.isArray(first.results)
    ? (first.results as Array<{ dimension_values?: unknown; value?: number }>).map((result) => ({
      dimensionValues: Array.isArray(result.dimension_values)
        ? (result.dimension_values as unknown[]).map((value) => String(value))
        : [],
      value: typeof result.value === 'number' ? result.value : 0,
    }))
    : [];
  if (results.length === 0) return undefined;
  return { dimensionKeys, results };
}

/**
 * Insights de una pieza o de la cuenta. Las métricas ya llegan validadas contra
 * la tabla documentada (domain/Insights.ts): aquí solo se eligen los parámetros
 * de cada alcance. Sin consulta, se piden las de siempre.
 */
export async function getInsights(
  request: GraphRequest,
  account: Account,
  mediaId?: string,
  query: InsightsQuery = {},
): Promise<readonly Insight[]> {
  const metrics = query.metrics ?? (mediaId === undefined ? DEFAULT_ACCOUNT_INSIGHT_METRICS : DEFAULT_MEDIA_INSIGHT_METRICS);
  const params: Record<string, string> = { metric: metrics.join(',') };
  if (mediaId === undefined) {
    // En la cuenta `period` es obligatorio y los totales del día llevan metric_type.
    params.period = query.period ?? 'day';
    params.metric_type = query.metricType ?? 'total_value';
  } else {
    // En una pieza Meta responde siempre lifetime; el periodo solo se manda si se pidió.
    if (query.period !== undefined) params.period = query.period;
    if (query.metricType !== undefined) params.metric_type = query.metricType;
  }
  if (query.breakdown !== undefined) params.breakdown = query.breakdown;
  if (query.timeframe !== undefined) params.timeframe = query.timeframe;
  const response = await request<GraphResponse>(account, `/${mediaId ?? account.id}/insights`, params);
  return (response.data ?? []).map((entry) => {
    const breakdown = breakdownOf(entry);
    return {
      name: String(entry.name ?? ''),
      values: valuesOf(entry),
      ...(breakdown === undefined ? {} : { breakdown }),
    };
  });
}
