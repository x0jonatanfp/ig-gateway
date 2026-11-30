import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, num, shorten, str } from "./fields.js";
import { fail, ok } from "./outcome.js";

const DEFAULT_LIMIT = 25;
const MAX_MEDIA_LIMIT = 50;
/** Meta limita las búsquedas de hashtags a 30 únicos cada 7 días por cuenta. */
const MAX_SLOTS = 30;

/** Id de un hashtag por su nombre (`hashtag_search`). */
export async function searchHashtag(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const query = str(params, "query").replace(/^#+/, "").trim();
  if (!query) return fail("query es obligatorio: el nombre del hashtag, sin la #.");
  const hashtag = await deps.gateway.searchHashtag(resolved.project, query);
  return ok(
    `Hashtag «${query}»: id ${hashtag.id}. Cada hashtag nuevo ocupa una de las ${MAX_SLOTS} plazas de 7 días de la cuenta. hashtag y hashtag_media van con ese id.`,
  );
}

/** Nombre y id de un hashtag (`hashtag`). */
export async function getHashtag(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const hashtagId = str(params, "hashtag_id");
  if (!hashtagId) return fail("hashtag_id es obligatorio.");
  const hashtag = await deps.gateway.getHashtag(resolved.project, hashtagId);
  return ok(
    `Hashtag ${hashtag.id}: «${hashtag.name ?? "(nombre no disponible)"}». Las piezas, con hashtag_media: feed top (más populares) o recent (últimas 24 h). Pedirlas cuenta como consultar el hashtag: ocupa plaza de las ${MAX_SLOTS} durante 7 días.`,
  );
}

/** Piezas públicas de un hashtag: las más populares o las de las últimas 24 h. */
export async function listHashtagMedia(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const hashtagId = str(params, "hashtag_id");
  if (!hashtagId) return fail("hashtag_id es obligatorio.");
  const feed = str(params, "feed") || "top";
  if (feed !== "top" && feed !== "recent") {
    return fail("feed debe ser top (más populares) o recent (últimas 24 h).");
  }
  const limit = Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? DEFAULT_LIMIT), 1),
    MAX_MEDIA_LIMIT,
  );
  const media = await deps.gateway.listHashtagMedia(
    resolved.project,
    hashtagId,
    feed,
    limit,
  );
  if (media.length === 0) {
    return ok(
      feed === "recent"
        ? "El hashtag no tiene piezas públicas en las últimas 24 h."
        : "Meta no devolvió piezas públicas para ese hashtag.",
    );
  }
  const lines = media.map((item) => {
    const counts = `${item.likeCount ?? 0} me gusta · ${item.commentsCount ?? 0} comentarios`;
    const link = item.permalink ?? "sin permalink";
    return `- ${item.id} · ${item.mediaType ?? "tipo desconocido"} · ${isoDay(item.timestamp)} · ${counts} · ${shorten(item.caption ?? "", 60)} · ${link}`;
  });
  const which =
    feed === "top" ? "más populares" : "de las últimas 24 h";
  return ok(
    `Piezas ${which} del hashtag ${hashtagId} (${media.length}):\n${lines.join("\n")}\nMeta no da el autor en este listado: usa el permalink. Estas piezas no se pueden comentar por API.`,
  );
}

/** Hashtags que ocupan plaza del límite de 30 en la ventana de 7 días. */
export async function listRecentlySearchedHashtags(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const limit = Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? MAX_SLOTS), 1),
    MAX_SLOTS,
  );
  const hashtags = await deps.gateway.listRecentlySearchedHashtags(
    resolved.project,
    limit,
  );
  const free = MAX_SLOTS - hashtags.length;
  if (hashtags.length === 0) {
    return ok(
      `La cuenta no ha buscado ningún hashtag en los últimos 7 días: tiene las ${MAX_SLOTS} plazas libres.`,
    );
  }
  const lines = hashtags.map((hashtag) => `- ${hashtag.id}`);
  return ok(
    `Hashtags con plaza ocupada (${hashtags.length} de ${MAX_SLOTS}; ${free} libres, ventana de 7 días):\n${lines.join("\n")}\nAquí solo vienen los ids, no los nombres.`,
  );
}
