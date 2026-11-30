import { createServer } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import {
  GetInsights,
  ListCollaborationInvites,
  ListCollaborativeMedia,
  ListCollaborators,
  MemoryAccountResolver,
  MemoryGateway,
  MemoryLog,
  MemoryStaging,
  RespondToCollaborationInvite,
  SetLike,
} from '../src/application/index.js';
import type { Account } from '../src/domain/Account.js';
import { likeTarget } from '../src/domain/Likes.js';
import { PublicationError } from '../src/domain/PublicationError.js';
import { createApp } from '../src/http/app.js';
import { GraphClient } from '../src/infrastructure/graph/GraphClient.js';

const account: Account = {
  id: 'ig-1',
  username: 'test',
  accessToken: 'token',
  tokenFingerprint: 'hash',
  capabilities: new Set(['media', 'comments', 'insights']),
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function fetchSequence(responses: unknown[], statuses?: number[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  let index = 0;
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const body = responses[Math.min(index, responses.length - 1)];
    const status = statuses?.[Math.min(index, (statuses?.length ?? 1) - 1)] ?? 200;
    index += 1;
    return jsonResponse(body, status);
  });
  return { calls, fetcher };
}

function paramsOf(call: { url?: string }): URLSearchParams {
  return new URL(String(call.url ?? 'https://graph.facebook.com/')).searchParams;
}

function graph(fetcher: ReturnType<typeof fetchSequence>['fetcher']) {
  return new GraphClient({ fetcher, pollIntervalMs: 0, sleep: async () => undefined });
}

describe('desired targets', () => {
  it('likeTarget pide exactamente un destino', () => {
    expect(likeTarget('media-1', undefined)).toEqual({ mediaId: 'media-1' });
    expect(likeTarget(undefined, 'comment-1')).toEqual({ commentId: 'comment-1' });
    expect(likeTarget('  ', 'comment-1')).toEqual({ commentId: 'comment-1' });
  });

  it('likeTarget rechaza ninguno o los dos con un 400', () => {
    for (const run of [() => likeTarget(undefined, undefined), () => likeTarget('m', 'c')]) {
      try {
        run();
        throw new Error('debería haber lanzado');
      } catch (error) {
        expect(error).toBeInstanceOf(PublicationError);
        expect((error as PublicationError).status).toBe(400);
      }
    }
  });
});

describe('graph: colaboración', () => {
  it('lista invitaciones con el límite pedido', async () => {
    const { calls, fetcher } = fetchSequence([
      { data: [{ media_id: 'm-1', media_owner_username: 'otra', caption: 'Hola', media_url: 'https://cdn/1.jpg' }] },
    ]);
    const invites = await graph(fetcher).listCollaborationInvites(account, 10);
    expect(String(calls[0]?.url)).toContain('/ig-1/collaboration_invites');
    expect(paramsOf(calls[0] ?? {}).get('limit')).toBe('10');
    expect(invites).toEqual([
      { mediaId: 'm-1', mediaOwnerUsername: 'otra', caption: 'Hola', mediaUrl: 'https://cdn/1.jpg' },
    ]);
  });

  it('acepta o rechaza en un POST con media_id y accept', async () => {
    const { calls, fetcher } = fetchSequence([{ success: true }, { success: true }]);
    const client = graph(fetcher);
    expect(await client.respondToCollaborationInvite(account, 'm-1', true)).toEqual({
      mediaId: 'm-1',
      accepted: true,
      success: true,
    });
    await client.respondToCollaborationInvite(account, 'm-2', false);
    const body = new URLSearchParams(String(calls[0]?.init?.body));
    expect(calls[0]?.init?.method).toBe('POST');
    expect(body.get('media_id')).toBe('m-1');
    expect(body.get('accept')).toBe('true');
    expect(new URLSearchParams(String(calls[1]?.init?.body)).get('accept')).toBe('false');
  });

  it('pagina las piezas colaborativas y corta si el cursor se repite', async () => {
    // La segunda página repite el cursor y solo trae un id ya visto: se corta ahí.
    const { calls, fetcher } = fetchSequence([
      { data: [{ id: 'a', permalink: 'https://instagram.com/p/a', like_count: 3 }], paging: { cursors: { after: 'next' } } },
      { data: [{ id: 'a' }], paging: { cursors: { after: 'next' } } },
      { data: [{ id: 'c' }], paging: { cursors: { after: 'next' } } },
    ]);
    const items = await graph(fetcher).listCollaborativeMedia(account, 50);
    expect(items).toEqual([
      { id: 'a', permalink: 'https://instagram.com/p/a', likeCount: 3 },
    ]);
    expect(paramsOf(calls[1] ?? {}).get('after')).toBe('next');
    expect(calls).toHaveLength(2);
  });

  it('colaboradores: usuario y estado de la invitación', async () => {
    const { calls, fetcher } = fetchSequence([
      { data: [{ id: '1', username: 'uno', invite_status: 'Accepted' }, { username: 'sin-id' }] },
    ]);
    const people = await graph(fetcher).listCollaborators(account, 'm-1');
    expect(String(calls[0]?.url)).toContain('/m-1/collaborators');
    expect(paramsOf(calls[0] ?? {}).get('fields')).toBe('id,username,invite_status');
    expect(people).toEqual([{ id: '1', username: 'uno', inviteStatus: 'Accepted' }]);
  });
});

describe('graph: likes', () => {
  it('postea y borra con media_id o comment_id', async () => {
    const { calls, fetcher } = fetchSequence([{ success: true }, { success: true }, { success: true }]);
    const client = graph(fetcher);
    await client.setLike(account, { mediaId: 'm-1' }, true);
    await client.setLike(account, { commentId: 'c-1' }, true);
    await client.setLike(account, { mediaId: 'm-1' }, false);
    expect(String(calls[0]?.url)).toContain('/ig-1/likes');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(String(calls[0]?.init?.body)).toContain('media_id=m-1');
    expect(String(calls[1]?.init?.body)).toContain('comment_id=c-1');
    expect(calls[2]?.init?.method).toBe('DELETE');
    expect(paramsOf(calls[2] ?? {}).get('media_id')).toBe('m-1');
  });

  it('un success false no se da por hecho', async () => {
    const { fetcher } = fetchSequence([{ success: false }]);
    expect(await graph(fetcher).setLike(account, { mediaId: 'm-1' }, true)).toMatchObject({ success: false });
  });
});

describe('graph: detalle de pieza, hijos, directos y audio', () => {
  it('getMedia mapea contadores y tipo de producto', async () => {
    const { calls, fetcher } = fetchSequence([
      {
        id: 'm-1',
        media_type: 'VIDEO',
        media_product_type: 'REELS',
        like_count: 4,
        comments_count: 2,
        total_like_count: 9,
        total_comments_count: 5,
        is_comment_enabled: false,
      },
    ]);
    const media = await graph(fetcher).getMedia(account, 'm-1');
    expect(String(calls[0]?.url)).toContain('/m-1?');
    expect(paramsOf(calls[0] ?? {}).get('fields')).toContain('media_product_type');
    expect(media).toMatchObject({
      id: 'm-1',
      mediaProductType: 'REELS',
      likeCount: 4,
      totalLikeCount: 9,
      totalCommentsCount: 5,
      isCommentEnabled: false,
    });
  });

  it('los hijos de un carrusel no piden permalink', async () => {
    const { calls, fetcher } = fetchSequence([
      { data: [{ id: 'h-1', media_type: 'IMAGE', media_url: 'https://cdn/1.jpg' }] },
    ]);
    const children = await graph(fetcher).listMediaChildren(account, 'm-1');
    expect(String(calls[0]?.url)).toContain('/m-1/children');
    expect(paramsOf(calls[0] ?? {}).get('fields')).toBe('id,media_type,media_url,thumbnail_url');
    expect(children).toEqual([{ id: 'h-1', mediaType: 'IMAGE', mediaUrl: 'https://cdn/1.jpg' }]);
  });

  it('live_media solo con los campos documentados', async () => {
    const { calls, fetcher } = fetchSequence([
      { data: [{ id: 'l-1', media_type: 'VIDEO', media_product_type: 'LIVE' }] },
    ]);
    const lives = await graph(fetcher).listLiveMedia(account, 5);
    expect(String(calls[0]?.url)).toContain('/ig-1/live_media');
    expect(paramsOf(calls[0] ?? {}).get('limit')).toBe('5');
    expect(lives).toEqual([{ id: 'l-1', mediaType: 'VIDEO', mediaProductType: 'LIVE' }]);
  });

  it('audio por id: user_id de la cuenta y enlace estable', async () => {
    const { calls, fetcher } = fetchSequence([
      {
        audio_id: 'a-1',
        title: 'Canción',
        display_artist: 'Artista',
        audio_type: 'music',
        duration_in_ms: 30_000,
        on_platform_audio_preview_link: 'https://instagram.com/reels/audio/a-1',
      },
    ]);
    const track = await graph(fetcher).getAudio(account, 'a-1');
    expect(paramsOf(calls[0] ?? {}).get('user_id')).toBe('ig-1');
    expect(track).toMatchObject({
      audioId: 'a-1',
      displayArtist: 'Artista',
      previewUrl: 'https://instagram.com/reels/audio/a-1',
    });
  });
});

describe('casos de uso', () => {
  it('responder una invitación exige media_id y acepta el booleano', async () => {
    const gateway = new MemoryGateway(account);
    const useCase = new RespondToCollaborationInvite(gateway, new MemoryAccountResolver(account));
    expect(await useCase.execute('/p', 'm-1', false)).toMatchObject({ mediaId: 'm-1', accepted: false });
    await expect(useCase.execute('/p', '  ', true)).rejects.toMatchObject({ status: 400 });
  });

  it('el límite de colaboración se valida antes de llamar a Meta', async () => {
    const gateway = new MemoryGateway(account);
    const useCase = new ListCollaborationInvites(gateway, new MemoryAccountResolver(account));
    await expect(useCase.execute('/p', undefined, 0)).rejects.toBeInstanceOf(PublicationError);
    await expect(new ListCollaborativeMedia(gateway, new MemoryAccountResolver(account)).execute('/p', undefined, 500)).rejects.toMatchObject({ status: 400 });
  });

  it('un like necesita un destino', async () => {
    const gateway = new MemoryGateway(account);
    const useCase = new SetLike(gateway, new MemoryAccountResolver(account));
    expect(await useCase.execute('/p', 'm-1')).toMatchObject({ target: 'media', liked: true });
    await expect(useCase.execute('/p', 'm-1', 'c-1')).rejects.toMatchObject({ status: 400 });
  });

  it('colaboradores y detalle pasan por el gateway', async () => {
    const gateway = new MemoryGateway(account);
    gateway.collaborators = [{ id: '1', username: 'uno', inviteStatus: 'Pending' }];
    gateway.mediaDetail = { id: 'm-1', mediaProductType: 'STORY' };
    expect(await new ListCollaborators(gateway, new MemoryAccountResolver(account)).execute('/p', 'm-1')).toHaveLength(1);
  });

  it('insights con métricas pregunta el tipo de pieza y lo valida', async () => {
    const gateway = new MemoryGateway(account);
    gateway.mediaDetail = { id: 'm-1', mediaProductType: 'STORY' };
    const useCase = new GetInsights(gateway, new MemoryAccountResolver(account));
    await useCase.execute('/p', 'm-1', undefined, { metrics: 'reach,navigation' });
    expect(gateway.lastInsightsQuery?.metrics).toEqual(['reach', 'navigation']);
    // `likes` no existe en la tabla de historia: falla sin gastar la llamada de insights.
    await expect(useCase.execute('/p', 'm-1', undefined, { metrics: 'likes' })).rejects.toMatchObject({ status: 400 });
  });

  it('insights de pieza sin métricas no pregunta el tipo (camino por defecto intacto)', async () => {
    const gateway = new MemoryGateway(account);
    const getMedia = vi.spyOn(gateway, 'getMedia');
    await new GetInsights(gateway, new MemoryAccountResolver(account)).execute('/p', 'm-1');
    expect(getMedia).not.toHaveBeenCalled();
    expect(gateway.lastInsightsQuery).toEqual({});
  });

  it('insights de cuenta validan periodo, desglose y ventana', async () => {
    const gateway = new MemoryGateway(account);
    const useCase = new GetInsights(gateway, new MemoryAccountResolver(account));
    await useCase.execute('/p', undefined, undefined, {
      metrics: 'follower_demographics',
      period: 'lifetime',
      breakdown: 'age',
      metricType: 'total_value',
      timeframe: 'this_month',
    });
    expect(gateway.lastInsightsMediaId).toBeUndefined();
    await expect(useCase.execute('/p', undefined, undefined, { metrics: 'online_followers' })).rejects.toMatchObject({ status: 400 });
    await expect(useCase.execute('/p', undefined, undefined, { metrics: 'reach', breakdown: 'age' })).rejects.toMatchObject({ status: 400 });
    await expect(useCase.execute('/p', undefined, undefined, { metrics: 'follower_demographics', period: 'lifetime' })).rejects.toMatchObject({ status: 400 });
    await expect(useCase.execute('/p', undefined, undefined, { metrics: ',,' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('http: colaboración, likes y detalle', () => {
  async function call(method: string, path: string, gateway: MemoryGateway, body?: unknown) {
    const app = createApp({
      gateway,
      staging: new MemoryStaging(),
      resolver: new MemoryAccountResolver(account),
      log: new MemoryLog(),
      authToken: 'secret',
      rateLimit: 1000,
    });
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('address');
    try {
      return await fetch(`http://127.0.0.1:${address.port}${path}`, {
        method,
        headers: { 'x-ig-gateway-token': 'secret', 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  }

  it('GET /v1/media/:id devuelve el detalle', async () => {
    const gateway = new MemoryGateway(account);
    gateway.mediaDetail = { id: 'm-1', mediaProductType: 'FEED', likeCount: 3 };
    const response = await call('GET', '/v1/media/m-1?project=/p', gateway);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: 'm-1', likeCount: 3 });
  });

  it('GET children, collaborators, live-media y audio/:id', async () => {
    const gateway = new MemoryGateway(account);
    gateway.mediaChildren = [{ id: 'h-1' }];
    gateway.collaborators = [{ id: 'c-1', username: 'uno', inviteStatus: 'Accepted' }];
    gateway.liveMedia = [{ id: 'l-1', mediaType: 'VIDEO' }];
    gateway.audioAsset = { audioId: 'a-1', title: 'Canción' };
    expect(await (await call('GET', '/v1/media/m-1/children?project=/p', gateway)).json()).toEqual([{ id: 'h-1' }]);
    expect(await (await call('GET', '/v1/media/m-1/collaborators?project=/p', gateway)).json()).toHaveLength(1);
    expect(await (await call('GET', '/v1/live-media?project=/p', gateway)).json()).toEqual([{ id: 'l-1', mediaType: 'VIDEO' }]);
    expect(await (await call('GET', '/v1/audio/a-1?project=/p', gateway)).json()).toMatchObject({ audioId: 'a-1' });
    expect(await (await call('GET', '/v1/collaboration/media?project=/p', gateway)).json()).toEqual([]);
  });

  it('POST /v1/collaboration/invites acepta y rechaza con accept', async () => {
    const gateway = new MemoryGateway(account);
    const accepted = await call('POST', '/v1/collaboration/invites', gateway, { project: '/p', mediaId: 'm-1', accept: true });
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({ mediaId: 'm-1', accepted: true });
    const rejected = await call('POST', '/v1/collaboration/invites', gateway, { project: '/p', mediaId: 'm-2', accept: false });
    expect(await rejected.json()).toMatchObject({ accepted: false });
    expect(gateway.inviteAnswers).toHaveLength(2);
  });

  it('POST /v1/collaboration/invites sin accept es 400', async () => {
    const gateway = new MemoryGateway(account);
    const response = await call('POST', '/v1/collaboration/invites', gateway, { project: '/p', mediaId: 'm-1' });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
    expect(gateway.inviteAnswers).toEqual([]);
  });

  it('GET /v1/collaboration/invites lista las pendientes', async () => {
    const gateway = new MemoryGateway(account);
    gateway.collaborationInvites = [{ mediaId: 'm-1', mediaOwnerUsername: 'otra' }];
    expect(await (await call('GET', '/v1/collaboration/invites?project=/p', gateway)).json()).toHaveLength(1);
  });

  it('POST y DELETE /v1/likes con un solo destino', async () => {
    const gateway = new MemoryGateway(account);
    const put = await call('POST', '/v1/likes', gateway, { project: '/p', mediaId: 'm-1' });
    expect(put.status).toBe(200);
    expect(await put.json()).toMatchObject({ target: 'media', id: 'm-1', liked: true });
    const removed = await call('DELETE', '/v1/likes?project=/p&commentId=c-1', gateway);
    expect(await removed.json()).toMatchObject({ target: 'comment', id: 'c-1', liked: false });
    expect(gateway.likes).toHaveLength(2);
  });

  it('POST /v1/likes con dos destinos es 400 y no escribe', async () => {
    const gateway = new MemoryGateway(account);
    const response = await call('POST', '/v1/likes', gateway, { project: '/p', mediaId: 'm-1', commentId: 'c-1' });
    expect(response.status).toBe(400);
    expect(gateway.likes).toEqual([]);
  });

  it('GET /v1/account/insights valida métricas no documentadas', async () => {
    const gateway = new MemoryGateway(account);
    const bad = await call('GET', '/v1/account/insights?project=/p&metrics=inventada', gateway);
    expect(bad.status).toBe(400);
    const wrongType = await call('GET', '/v1/account/insights?project=/p&metric_type=daily', gateway);
    expect(wrongType.status).toBe(400);
    const good = await call('GET', '/v1/account/insights?project=/p&metrics=reach&period=day', gateway);
    expect(good.status).toBe(200);
    expect(gateway.lastInsightsMediaId).toBeUndefined();
  });

  it('GET /v1/media/:id/insights rechaza un periodo que Meta no acepta en piezas', async () => {
    const gateway = new MemoryGateway(account);
    const response = await call('GET', '/v1/media/m-1/insights?project=/p&period=day', gateway);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  });
});
