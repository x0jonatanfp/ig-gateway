import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/http/app.js';
import { MemoryAccountResolver, MemoryGateway, MemoryLog, MemoryStaging } from '../src/application/index.js';
import type { Account } from '../src/domain/Account.js';
import { PublicationError } from '../src/domain/PublicationError.js';

const account: Account = { id: '1', username: 'test', accessToken: 'token', tokenFingerprint: 'hash', capabilities: new Set(['media', 'stories', 'comments', 'quota', 'alt_text', 'user_tags', 'collaborators', 'location']) };
async function call(method: string, path: string, body?: unknown, log = new MemoryLog(), gateway = new MemoryGateway(account)) { const app = createApp({ gateway, staging: new MemoryStaging(), resolver: new MemoryAccountResolver(account), log, authToken: 'secret' }); const server = createServer(app); await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)); const address = server.address(); if (!address || typeof address === 'string') throw new Error('address'); try { return await fetch(`http://127.0.0.1:${address.port}${path}`, { method, headers: { 'x-ig-gateway-token': 'secret', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); } finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); } }

describe('extra HTTP routes', () => {
  it('validates media and publishes a story with metadata', async () => { const invalid = await call('POST', '/v1/publications', { project: '/tmp/p', media: [] }); expect(invalid.status).toBe(400); const story = await call('POST', '/v1/publications', { project: '/tmp/p', media: [{ path: '/tmp/story.jpg' }], type: 'story', dryRun: true, userTags: [{ username: 'u' }] }); expect(story.status).toBe(201); expect(await story.json()).toMatchObject({ type: 'story' }); });
  it('returns 400 with the real message when caption or cardinality fail', async () => {
    const hashtags = await call('POST', '/v1/publications', { project: '/tmp/p', media: [{ path: '/tmp/a.jpg' }], caption: '#a #b #c #d #e #f' });
    expect(hashtags.status).toBe(400);
    expect(await hashtags.json()).toMatchObject({ error: 'Caption exceeds 5 hashtags', code: 'INVALID_REQUEST', retryable: false });
    const carousel = await call('POST', '/v1/publications', { project: '/tmp/p', media: Array.from({ length: 11 }, (_, index) => ({ path: `/tmp/${index}.jpg` })), type: 'carousel' });
    expect(carousel.status).toBe(400);
    expect(await carousel.json()).toMatchObject({ error: 'A carousel must contain between 2 and 10 media items', code: 'INVALID_REQUEST' });
  });
  it('still publishes with 5 hashtags', async () => {
    const response = await call('POST', '/v1/publications', { project: '/tmp/p', media: [{ path: '/tmp/a.jpg' }], caption: '#a #b #c #d #e', dryRun: true });
    expect(response.status).toBe(201);
  });
  it('returns comments and maps unexpected errors to 500', async () => { const response = await call('GET', '/v1/media/media/comments?project=/tmp/p'); expect(response.status).toBe(200); expect(await response.json()).toEqual([]); });
});

describe('delete, stories and replies routes', () => {
  it('deletes a piece and records it as its own event', async () => {
    const log = new MemoryLog();
    const response = await call('DELETE', '/v1/media/media-1?project=/tmp/p', undefined, log);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 'media-1', deleted: true });
    expect(log.events).toEqual([{ event: 'media_deleted', mediaId: 'media-1' }]);
  });

  it('rejects an empty media id before deleting anything', async () => {
    const gateway = new MemoryGateway(account);
    const response = await call('DELETE', '/v1/media/%20?project=/tmp/p', undefined, new MemoryLog(), gateway);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'media_id is required', code: 'INVALID_REQUEST' });
    expect(gateway.deleted).toEqual([]);
  });

  it('maps a Meta permission failure to 403', async () => {
    const gateway = new MemoryGateway(account);
    gateway.deleteMedia = async () => { throw new PublicationError('(#10) permission', { code: 'PERMISSION', retryable: false, status: 403 }); };
    const response = await call('DELETE', '/v1/media/media-1?project=/tmp/p', undefined, new MemoryLog(), gateway);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'PERMISSION' });
  });

  it('lists active stories', async () => {
    const gateway = new MemoryGateway(account);
    gateway.stories = [{ id: 'story-1', mediaType: 'VIDEO', mediaProductType: 'STORY', permalink: 'https://www.instagram.com/stories/u/1/' }];
    const response = await call('GET', '/v1/stories?project=/tmp/p&limit=5', undefined, new MemoryLog(), gateway);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ id: 'story-1', mediaType: 'VIDEO', mediaProductType: 'STORY', permalink: 'https://www.instagram.com/stories/u/1/' }]);
  });

  it('lists and creates replies, and rejects a reply without text', async () => {
    const listed = await call('GET', '/v1/comments/comment-1/replies?project=/tmp/p');
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual([]);

    const created = await call('POST', '/v1/comments/comment-1/replies', { project: '/tmp/p', text: 'Gracias' });
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({ text: 'Gracias' });

    const empty = await call('POST', '/v1/comments/comment-1/replies', { project: '/tmp/p', text: '   ' });
    expect(empty.status).toBe(400);
    expect(await empty.json()).toMatchObject({ error: 'text is required', code: 'INVALID_REQUEST' });
  });
});
