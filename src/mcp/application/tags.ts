import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, num, shorten } from "./fields.js";
import { ok } from "./outcome.js";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

/** Piezas de otras cuentas en las que han etiquetado a esta (`tags`). */
export async function listTags(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const limit = Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? DEFAULT_LIMIT), 1),
    MAX_LIMIT,
  );
  const tags = await deps.gateway.listTags(resolved.project, limit);
  if (tags.length === 0) {
    return ok(
      "Nadie ha etiquetado a la cuenta en una pieza. Meta no devuelve las piezas privadas.",
    );
  }
  const lines = tags.map((tag) => {
    const author = tag.username ? `@${tag.username}` : "sin autor";
    return `- ${tag.id} · ${author} · ${tag.mediaType ?? "tipo desconocido"} · ${isoDay(tag.timestamp)} · ${shorten(tag.caption ?? "", 80)} · ${tag.permalink}`;
  });
  return ok(
    `Piezas de otras cuentas con la cuenta etiquetada (${tags.length}):\n${lines.join("\n")}`,
  );
}
