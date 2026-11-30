import type { InsightRecord, InsightsQueryInput, ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { str } from "./fields.js";
import { fail, ok } from "./outcome.js";

/** Un resultado de desglose como `media_product_type=FEED`. */
function formatBreakdown(insight: InsightRecord): string[] {
  const breakdown = insight.breakdown;
  if (breakdown === undefined) return [];
  return breakdown.results.map((result) => {
    const pairs = result.dimensionValues.map(
      (value, index) => `${breakdown.dimensionKeys[index] ?? "dimension"}=${value}`,
    );
    return `  · ${pairs.length === 0 ? "total" : pairs.join(" · ")}: ${result.value}`;
  });
}

/**
 * Insights de una pieza (con `media_id`) o de la cuenta (sin él). Sin `metrics`,
 * el gateway pide las métricas de siempre.
 */
export async function getInsights(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const metricType = str(params, "metric_type");
  if (
    metricType !== "" &&
    metricType !== "time_series" &&
    metricType !== "total_value"
  ) {
    return fail("metric_type debe ser time_series o total_value.");
  }
  const query: InsightsQueryInput = {
    ...(str(params, "metrics") === "" ? {} : { metrics: str(params, "metrics") }),
    ...(str(params, "period") === "" ? {} : { period: str(params, "period") }),
    ...(str(params, "breakdown") === "" ? {} : { breakdown: str(params, "breakdown") }),
    ...(metricType === ""
      ? {}
      : { metricType: metricType as "time_series" | "total_value" }),
    ...(str(params, "timeframe") === "" ? {} : { timeframe: str(params, "timeframe") }),
  };
  const mediaId = str(params, "media_id");
  const insights = await deps.gateway.getInsights(
    resolved.project,
    mediaId === "" ? undefined : mediaId,
    // Sin opciones no se manda nada: el gateway pide las métricas de siempre.
    Object.keys(query).length === 0 ? undefined : query,
  );
  const scope = mediaId === "" ? "la cuenta" : mediaId;
  if (insights.length === 0) {
    return ok(`Meta no devolvió métricas de insights para ${scope}.`);
  }
  const lines = insights.flatMap((insight) => {
    const values = insight.values.map((entry) =>
      entry.endTime === undefined
        ? `${entry.value}`
        : `${entry.value} (${entry.endTime.slice(0, 10)})`,
    );
    return [
      `- ${insight.name}: ${values.length === 0 ? "sin valores" : values.join(", ")}`,
      ...formatBreakdown(insight),
    ];
  });
  return ok(`Insights de ${scope}:\n${lines.join("\n")}`);
}
