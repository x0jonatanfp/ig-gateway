import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { str } from "./fields.js";
import { fail, ok } from "./outcome.js";

/**
 * Borra una pieza publicada. Irreversible: sin `confirm: true` no se llama al
 * gateway. Antes conviene enseñar la pieza (permalink de `media`) y esperar el sí.
 */
export async function deleteMedia(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  if (params.confirm !== true) {
    return fail(
      "delete_media exige confirm: true. No se ha borrado nada en Instagram.",
    );
  }
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio.");
  const result = await deps.gateway.deleteMedia(resolved.project, mediaId);
  if (!result.deleted) {
    return fail(`Meta no ha confirmado el borrado de la pieza ${mediaId}.`);
  }
  return ok(
    `Pieza ${result.id} borrada de Instagram. No se puede recuperar.`,
  );
}
