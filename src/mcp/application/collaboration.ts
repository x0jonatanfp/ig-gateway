import type { ToolOutcome } from "../domain/ig-gateway-port.js";
import { resolveProject } from "./context.js";
import type { UseCaseDeps } from "./context.js";
import { isoDay, num, shorten, str } from "./fields.js";
import { fail, ok } from "./outcome.js";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function limitOf(params: Record<string, unknown>): number {
  return Math.min(
    Math.max(Math.trunc(num(params, "limit") ?? DEFAULT_LIMIT), 1),
    MAX_LIMIT,
  );
}

/** Invitaciones de colaboración pendientes: otra cuenta quiere que aparezcas en su pieza. */
export async function listCollaborationInvites(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const invites = await deps.gateway.listCollaborationInvites(
    resolved.project,
    limitOf(params),
  );
  if (invites.length === 0) {
    return ok("No hay invitaciones de colaboración pendientes.");
  }
  const lines = invites.map((invite) => {
    const owner = invite.mediaOwnerUsername
      ? `@${invite.mediaOwnerUsername}`
      : "cuenta desconocida";
    const caption = invite.caption ? ` · ${shorten(invite.caption, 80)}` : "";
    return `- ${invite.mediaId} · ${owner}${caption}`;
  });
  return ok(
    `Invitaciones pendientes (${invites.length}):\n${lines.join("\n")}\n` +
      "Para aceptar o rechazar: respond_collaboration_invite con media_id y accept, y confirm: true.",
  );
}

/** Acepta o rechaza una invitación. Escritura real: exige `confirm: true`. */
export async function respondCollaborationInvite(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  if (params.confirm !== true) {
    return fail(
      "respond_collaboration_invite exige confirm: true. No se ha aceptado ni rechazado nada.",
    );
  }
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio: la pieza de la invitación.");
  const accept = params.accept;
  if (typeof accept !== "boolean") {
    return fail("accept es obligatorio y booleano: true acepta, false rechaza.");
  }
  const answer = await deps.gateway.respondToCollaborationInvite(
    resolved.project,
    mediaId,
    accept,
  );
  if (!answer.success) {
    return fail(
      `Meta no ha confirmado ${accept ? "la aceptación" : "el rechazo"} de la invitación ${mediaId}.`,
    );
  }
  return ok(
    accept
      ? `Invitación aceptada: la cuenta aparece como colaboradora en la pieza ${answer.mediaId}.`
      : `Invitación rechazada: la cuenta no colaborará en la pieza ${answer.mediaId}.`,
  );
}

/** Piezas en las que la cuenta es colaboradora. */
export async function listCollaborativeMedia(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const items = await deps.gateway.listCollaborativeMedia(
    resolved.project,
    limitOf(params),
  );
  if (items.length === 0) {
    return ok("La cuenta no aparece como colaboradora en ninguna pieza.");
  }
  const lines = items.map((item) => {
    const owner = item.username ? `@${item.username}` : "sin autor";
    const caption = item.caption ? ` · ${shorten(item.caption, 80)}` : "";
    const counts =
      item.likeCount === undefined && item.commentsCount === undefined
        ? ""
        : ` · ${item.likeCount ?? "?"} likes · ${item.commentsCount ?? "?"} comentarios`;
    return `- ${item.id} · ${owner} · ${isoDay(item.timestamp)} · ${item.permalink ?? "sin permalink"}${counts}${caption}`;
  });
  return ok(
    `Piezas como colaborador (${items.length}):\n${lines.join("\n")}`,
  );
}

/** Colaboradores de una pieza y el estado de su invitación. */
export async function listCollaborators(
  deps: UseCaseDeps,
  params: Record<string, unknown>,
): Promise<ToolOutcome> {
  const resolved = resolveProject(params, deps.defaultProject);
  if (!resolved.ok) return resolved.outcome;
  const mediaId = str(params, "media_id");
  if (!mediaId) return fail("media_id es obligatorio.");
  const collaborators = await deps.gateway.listCollaborators(
    resolved.project,
    mediaId,
  );
  if (collaborators.length === 0) {
    return ok(`La pieza ${mediaId} no tiene colaboradores.`);
  }
  const lines = collaborators.map((collaborator) => {
    const who = collaborator.username ? `@${collaborator.username}` : collaborator.id;
    return `- ${who} · ${collaborator.inviteStatus ?? "estado desconocido"}`;
  });
  return ok(
    `Colaboradores de la pieza ${mediaId} (${collaborators.length}):\n${lines.join("\n")}`,
  );
}
