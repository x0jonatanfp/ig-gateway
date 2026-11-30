import type { Account } from '../../domain/Account.js';
import {
  DEFAULT_COLLABORATION_LIMIT,
  MAX_COLLABORATION_LIMIT,
  type CollaborationInvite,
  type CollaborationInviteAnswer,
  type CollaborativeMedia,
  type Collaborator,
} from '../../domain/Collaboration.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

// `total_*` y `saved_count` no valen en hijos de carrusel; en la arista de la
// cuenta sí. Se piden los campos que Meta documenta para `collaborative_media`.
const COLLABORATIVE_MEDIA_FIELDS = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,username,timestamp,like_count,comments_count';
const COLLABORATOR_FIELDS = 'id,username,invite_status';

/**
 * Invitaciones pendientes (`GET /{ig-user-id}/collaboration_invites`). Meta
 * devuelve 10 por defecto y no documenta máximo; se pide una sola página.
 */
export async function listCollaborationInvites(
  request: GraphRequest,
  account: Account,
  limit = DEFAULT_COLLABORATION_LIMIT,
): Promise<readonly CollaborationInvite[]> {
  const response = await request<GraphResponse>(account, `/${account.id}/collaboration_invites`, {
    limit: String(Math.min(limit, MAX_COLLABORATION_LIMIT)),
  });
  return (response.data ?? []).flatMap((entry) => {
    const mediaId = typeof entry.media_id === 'string' ? entry.media_id : undefined;
    if (!mediaId) return [];
    return [{
      mediaId,
      ...(typeof entry.media_owner_username === 'string' ? { mediaOwnerUsername: entry.media_owner_username } : {}),
      ...(typeof entry.caption === 'string' ? { caption: entry.caption } : {}),
      ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
    }];
  });
}

/**
 * Acepta o rechaza una invitación (`POST /{ig-user-id}/collaboration_invites`).
 * `accept` viaja como booleano en el formulario; Meta responde `{success:true}`.
 */
export async function respondToCollaborationInvite(
  request: GraphRequest,
  account: Account,
  mediaId: string,
  accept: boolean,
): Promise<CollaborationInviteAnswer> {
  const response = await request<GraphResponse>(
    account,
    `/${account.id}/collaboration_invites`,
    { media_id: mediaId, accept: String(accept) },
    'POST',
  );
  return { mediaId, accepted: accept, success: response.success !== false };
}

/**
 * Piezas en las que la cuenta es colaboradora (`GET /{ig-user-id}/collaborative_media`).
 * Pagina con `after` como el resto de aristas, sin repetir ids si un cursor se
 * repite.
 */
export async function listCollaborativeMedia(
  request: GraphRequest,
  account: Account,
  limit = DEFAULT_COLLABORATION_LIMIT,
): Promise<readonly CollaborativeMedia[]> {
  const cap = Math.min(limit, MAX_COLLABORATION_LIMIT);
  const items: CollaborativeMedia[] = [];
  const seen = new Set<string>();
  let after = '';
  for (let page = 0; page < 10 && items.length < cap; page += 1) {
    const params: Record<string, string> = { fields: COLLABORATIVE_MEDIA_FIELDS, limit: String(cap) };
    if (after) params.after = after;
    const response = await request<GraphResponse>(account, `/${account.id}/collaborative_media`, params);
    let added = 0;
    for (const entry of response.data ?? []) {
      const id = typeof entry.id === 'string' ? entry.id : undefined;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      added += 1;
      items.push({
        id,
        ...(typeof entry.permalink === 'string' ? { permalink: entry.permalink } : {}),
        ...(typeof entry.caption === 'string' ? { caption: entry.caption } : {}),
        ...(typeof entry.media_type === 'string' ? { mediaType: entry.media_type } : {}),
        ...(typeof entry.media_product_type === 'string' ? { mediaProductType: entry.media_product_type } : {}),
        ...(typeof entry.media_url === 'string' ? { mediaUrl: entry.media_url } : {}),
        ...(typeof entry.thumbnail_url === 'string' ? { thumbnailUrl: entry.thumbnail_url } : {}),
        ...(typeof entry.username === 'string' ? { username: entry.username } : {}),
        ...(typeof entry.timestamp === 'string' ? { timestamp: entry.timestamp } : {}),
        ...(typeof entry.like_count === 'number' ? { likeCount: entry.like_count } : {}),
        ...(typeof entry.comments_count === 'number' ? { commentsCount: entry.comments_count } : {}),
      });
    }
    after = response.paging?.cursors?.after ?? '';
    if (!after || added === 0) break;
  }
  return items.slice(0, cap);
}

/** Colaboradores de una pieza y en qué estado está su invitación. */
export async function listCollaborators(
  request: GraphRequest,
  account: Account,
  mediaId: string,
): Promise<readonly Collaborator[]> {
  const response = await request<GraphResponse>(account, `/${mediaId}/collaborators`, { fields: COLLABORATOR_FIELDS });
  return (response.data ?? []).flatMap((entry) => {
    const id = typeof entry.id === 'string' ? entry.id : undefined;
    if (!id) return [];
    return [{
      id,
      ...(typeof entry.username === 'string' ? { username: entry.username } : {}),
      ...(typeof entry.invite_status === 'string' ? { inviteStatus: entry.invite_status } : {}),
    }];
  });
}
