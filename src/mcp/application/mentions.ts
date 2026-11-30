import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, shorten, str } from "./fields.js";
import { fail, ok } from "./outcome.js";

/** Pieza en la que mencionan a la cuenta en el caption (`mentioned_media`). */
export async function getMentionedMedia(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio.");
  const mention = await deps.gateway.getMentionedMedia(resolved.project, mediaId);
  const facts = [
    mention.username ? `@${mention.username}` : "autor no disponible",
    mention.mediaType ?? "tipo desconocido",
    isoDay(mention.timestamp),
    `${mention.likeCount ?? 0} me gusta`,
    `${mention.commentsCount ?? 0} comentarios`,
  ];
  const caption = mention.caption ? shorten(mention.caption, 200) : "(sin caption)";
  const url = mention.mediaUrl
    ? `\nURL de la media (caduca): ${mention.mediaUrl}`
    : "";
  return ok(
    `Mención en la pieza ${mention.id}: ${facts.join(" · ")}\n${caption}${url}\nMeta devuelve el caption sin la @. Para responder, reply_to_mention con media_id ${mention.id} y confirm: true.`,
  );
}

/** Comentario en el que mencionan a la cuenta (`mentioned_comment`). */
export async function getMentionedComment(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const commentId = str(params, "comment_id");
  if (!commentId) return fail("comment_id es obligatorio.");
  const mention = await deps.gateway.getMentionedComment(
    resolved.project,
    commentId,
  );
  const mediaId = mention.mediaId ?? "";
  const how = mediaId
    ? `Para responder, reply_to_mention con media_id ${mediaId}, comment_id ${mention.id} y confirm: true.`
    : "Para responder hace falta el id de la pieza: Meta no lo ha devuelto, pídelo antes de reply_to_mention.";
  return ok(
    `Mención en el comentario ${mention.id}: ${isoDay(mention.timestamp)} · ${mention.likeCount ?? 0} me gusta${mediaId ? ` · pieza ${mediaId}` : ""}\n${shorten(mention.text, 300)}\n${how}`,
  );
}

/**
 * Comenta una mención (`POST /{ig-user-id}/mentions`). Con `comment_id` la
 * respuesta va dentro de ese comentario; sin él, en la pieza.
 */
export async function replyToMention(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  if (params.confirm !== true) {
    return fail(
      "reply_to_mention exige confirm: true. No se ha comentado nada en Instagram.",
    );
  }
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  const text = str(params, "text");
  if (!mediaId) return fail("media_id es obligatorio: la pieza mencionada.");
  if (!text) return fail("text es obligatorio: la respuesta que se publica.");
  const commentId = str(params, "comment_id") || undefined;
  const reply = await deps.gateway.replyToMention(
    resolved.project,
    mediaId,
    text,
    commentId,
  );
  const where = commentId
    ? `en el comentario ${commentId}`
    : `en la pieza ${mediaId}`;
  return ok(
    `Respuesta publicada (id ${reply.id}) ${where}: «${shorten(text, 120)}».`,
  );
}
