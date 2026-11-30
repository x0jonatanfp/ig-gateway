import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, num, shorten, str } from "./fields.js";
import { fail, ok } from "./outcome.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Pieza por id con sus contadores y su `mediaProductType`. */
export async function mediaDetail(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio.");
  const media = await deps.gateway.getMedia(resolved.project, mediaId);
  const facts = [
    media.mediaType,
    media.mediaProductType,
    isoDay(media.timestamp),
    media.username ? `@${media.username}` : undefined,
    media.likeCount === undefined ? undefined : `${media.likeCount} likes`,
    media.commentsCount === undefined ? undefined : `${media.commentsCount} comentarios`,
    media.totalLikeCount === undefined
      ? undefined
      : `${media.totalLikeCount} likes totales`,
    media.totalCommentsCount === undefined
      ? undefined
      : `${media.totalCommentsCount} comentarios totales`,
    media.isCommentEnabled === undefined
      ? undefined
      : media.isCommentEnabled
        ? "comentarios abiertos"
        : "comentarios cerrados",
  ].filter((fact): fact is string => fact !== undefined);
  const lines = [
    `- id: ${media.id}`,
    ...(media.permalink === undefined ? [] : [`- permalink: ${media.permalink}`]),
    ...(facts.length === 0 ? [] : [`- ${facts.join(" · ")}`]),
    ...(media.caption === undefined || media.caption === ""
      ? []
      : [`- caption: ${shorten(media.caption, 200)}`]),
    ...(media.altText === undefined ? [] : [`- alt: ${shorten(media.altText, 120)}`]),
    ...(media.mediaUrl === undefined
      ? []
      : [`- media: ${media.mediaUrl} (caduca)`]),
  ];
  return ok(`Pieza ${media.id}:\n${lines.join("\n")}`);
}

/** Hijos de un carrusel, en el orden en que los devuelve Meta. */
export async function mediaChildren(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio.");
  const children = await deps.gateway.listMediaChildren(
    resolved.project,
    mediaId,
  );
  if (children.length === 0) {
    return ok(
      `La pieza ${mediaId} no tiene hijos: no es un carrusel (o Meta no los devuelve).`,
    );
  }
  const lines = children.map(
    (child, index) =>
      `${index + 1}. ${child.id} · ${child.mediaType ?? "tipo desconocido"} · ${child.mediaUrl ?? child.thumbnailUrl ?? "sin URL"}`,
  );
  return ok(
    `Hijos de ${mediaId} (${children.length}):\n${lines.join("\n")}\n` +
      "Los hijos no tienen permalink ni insights propios, y un carrusel se borra entero por el id del contenedor.",
  );
}

/** Directos en emisión ahora mismo. */
export async function liveMedia(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const limit = Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? DEFAULT_LIMIT), 1),
    MAX_LIMIT,
  );
  const lives = await deps.gateway.listLiveMedia(resolved.project, limit);
  if (lives.length === 0) {
    return ok(
      "La cuenta no está en directo ahora mismo. Meta solo devuelve los directos en emisión: no hay histórico.",
    );
  }
  const lines = lives.map(
    (live) =>
      `- ${live.id} · ${live.mediaType ?? "tipo desconocido"} · ${live.permalink ?? "sin permalink"}`,
  );
  return ok(`Directos en emisión (${lives.length}):\n${lines.join("\n")}`);
}
