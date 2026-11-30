import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { str } from "./fields.js";
import { fail, ok } from "./outcome.js";

/**
 * Da o quita un like a una pieza o a un comentario. Meta exige
 * `instagram_manage_engagement`; sin ese permiso la respuesta es PERMISSION y
 * no hay reintento que lo arregle.
 */
export async function setLike(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
  liked: boolean,
): Promise<ToolOutcome> {
  const action = liked ? "like" : "unlike";
  if (params.confirm !== true) {
    return fail(`${action} exige confirm: true. No se ha tocado nada en Instagram.`);
  }
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  const commentId = str(params, "comment_id");
  if (mediaId !== "" && commentId !== "") {
    return fail(
      "media_id y comment_id son excluyentes: elige uno. No se ha tocado nada.",
    );
  }
  if (mediaId === "" && commentId === "") {
    return fail("Hace falta media_id o comment_id.");
  }
  const result = await deps.gateway.setLike(
    resolved.project,
    commentId === "" ? { mediaId } : { commentId },
    liked,
  );
  const where = result.target === "media" ? "la pieza" : "el comentario";
  const from = result.target === "media" ? "de la pieza" : "del comentario";
  if (!result.success) {
    return fail(
      `Meta no ha confirmado el ${liked ? "like" : "like quitado"} en ${where} ${result.id}.`,
    );
  }
  return ok(
    liked
      ? `Like puesto en ${where} ${result.id}.`
      : `Like quitado ${from} ${result.id}.`,
  );
}

/** `like`: pone el like. */
export async function like(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  return setLike(deps, params, true);
}

/** `unlike`: quita el like. */
export async function unlike(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  return setLike(deps, params, false);
}
