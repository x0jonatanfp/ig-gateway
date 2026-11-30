import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, num } from "./fields.js";
import { ok } from "./outcome.js";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

/** Historias activas: Meta solo devuelve las de las últimas 24 horas. */
export async function listStories(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const limit = Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? DEFAULT_LIMIT), 1),
    MAX_LIMIT,
  );
  const stories = await deps.gateway.listStories(resolved.project, limit);
  if (stories.length === 0) {
    return ok("La cuenta no tiene historias activas (Meta solo las da 24 h).");
  }
  const lines = stories.map((story) => {
    const type = story.mediaProductType ?? story.mediaType ?? "tipo desconocido";
    const link = story.permalink ? ` · ${story.permalink}` : "";
    return `- ${story.id} · ${type} · ${isoDay(story.timestamp)}${link}`;
  });
  return ok(
    `Historias activas (${stories.length}):\n${lines.join("\n")}\nLas URLs de media de Meta caducan; si hacen falta, descárgalas en el momento.`,
  );
}
