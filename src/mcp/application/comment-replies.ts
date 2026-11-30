import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, shorten, str } from "./fields.js";
import { fail, ok } from "./outcome.js";

/** Respuestas de un comentario concreto, con el id de cada una. */
export async function listReplies(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const commentId = str(params, "comment_id");
  if (!commentId) return fail("comment_id es obligatorio.");
  const replies = await deps.gateway.listReplies(resolved.project, commentId);
  if (replies.length === 0) {
    return ok(`El comentario ${commentId} no tiene respuestas.`);
  }
  const lines = replies.map((reply) => {
    const author = reply.username ? `@${reply.username}` : "sin autor";
    return `- ${reply.id} · ${author} · ${isoDay(reply.createdAt)} · ${shorten(reply.text ?? "", 120)}`;
  });
  return ok(
    `Respuestas del comentario ${commentId} (${replies.length}):\n${lines.join("\n")}`,
  );
}

/**
 * Responde a un comentario concreto. Meta solo admite responder a comentarios
 * de primer nivel y no ocultos; las respuestas a una respuesta van al padre.
 */
export async function replyToComment(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  if (params.confirm !== true) {
    return fail(
      "reply_to_comment exige confirm: true. No se ha respondido nada en Instagram.",
    );
  }
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const commentId = str(params, "comment_id");
  const text = str(params, "text");
  if (!commentId) return fail("comment_id es obligatorio.");
  if (!text) return fail("text es obligatorio: la respuesta que se publica.");
  const reply = await deps.gateway.replyToComment(
    resolved.project,
    commentId,
    text,
  );
  return ok(
    `Respuesta publicada (id ${reply.id}) en el comentario ${commentId}: «${shorten(text, 120)}».`,
  );
}
