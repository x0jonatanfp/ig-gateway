import { createServer } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import {
  GetHashtag,
  GetMentionedComment,
  GetMentionedMedia,
  ListHashtagMedia,
  ListRecentlySearchedHashtags,
  ListTags,
  MemoryAccountResolver,
  MemoryGateway,
  MemoryLog,
  MemoryStaging,
  ReplyToMention,
  SearchHashtag,
} from '../src/application/index.js';
import type { Account } from '../src/domain/Account.js';
import { PublicationError } from '../src/domain/PublicationError.js';
import { createApp } from '../src/http/app.js';
import { GraphClient } from '../src/infrastructure/graph/GraphClient.js';

const account: Account = { id: 'ig-1', username: 'test', accessToken: 'token', tokenFingerprint: 'hash', capabilities: new Set(['media', 'comments']) };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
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

function setup() {
  const gateway = new MemoryGateway(account);
  return { gateway, resolver: new MemoryAccountResolver(account) };
}

async function call(method: string, path: string, gateway: MemoryGateway, body?: unknown) {
  const app = createApp({ gateway, staging: new MemoryStaging(), resolver: new MemoryAccountResolver(account), log: new MemoryLog(), authToken: 'secret' });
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

describe('Graph tags and mentions', () => {
  it('pages /tags with the after cursor, which is all Meta returns there', async () => {
    const { calls, fetcher } = fetchSequence([
      {
        data: [{ id: 'tag-1', permalink: 'https://www.instagram.com/p/AAA/', caption: 'Con @test', media_type: 'IMAGE', timestamp: '2026-11-29T12:00:00+0000', username: 'otra_cuenta' }],
        paging: { cursors: { after: 'CURSOR-1' } },
      },
      { data: [{ id: 'tag-2', permalink: 'https://www.instagram.com/p/BBB/' }], paging: { cursors: {} } },
    ]);
    const tags = await new GraphClient({ fetcher }).listTags(account, 10);
    expect(tags).toEqual([
      { id: 'tag-1', permalink: 'https://www.instagram.com/p/AAA/', caption: 'Con @test', mediaType: 'IMAGE', timestamp: '2026-11-29T12:00:00+0000', username: 'otra_cuenta' },
      { id: 'tag-2', permalink: 'https://www.instagram.com/p/BBB/', caption: '' },
    ]);
    expect(calls).toHaveLength(2);
    expect(String(calls[0]?.url)).toContain('/ig-1/tags');
    expect(paramsOf(calls[0] ?? {}).get('fields')).toContain('username');
    expect(paramsOf(calls[1] ?? {}).get('after')).toBe('CURSOR-1');
  });

  it('reads a mentioned media by expanding the account node', async () => {
    const { calls, fetcher } = fetchSequence([
      { mentioned_media: { id: 'media-9', caption: 'Gracias @test', media_type: 'IMAGE', media_url: 'https://cdn.example/9.jpg', username: 'otra_cuenta', timestamp: '2026-11-29T12:00:00+0000', like_count: '7', comments_count: '2' } },
    ]);
    const mention = await new GraphClient({ fetcher }).getMentionedMedia(account, 'media-9');
    expect(mention).toEqual({ id: 'media-9', caption: 'Gracias @test', mediaType: 'IMAGE', mediaUrl: 'https://cdn.example/9.jpg', username: 'otra_cuenta', timestamp: '2026-11-29T12:00:00+0000', likeCount: 7, commentsCount: 2 });
    expect(paramsOf(calls[0] ?? {}).get('fields')).toBe('mentioned_media.media_id(media-9){caption,comments_count,id,like_count,media_type,media_url,timestamp,username}');
  });

  it('reads a mentioned comment with the piece it belongs to', async () => {
    const { calls, fetcher } = fetchSequence([
      { mentioned_comment: { id: 'comment-9', text: 'Con @test', like_count: 1, timestamp: '2026-11-29T12:05:00+0000', media: { id: 'media-9' } } },
    ]);
    const mention = await new GraphClient({ fetcher }).getMentionedComment(account, 'comment-9');
    expect(mention).toEqual({ id: 'comment-9', text: 'Con @test', timestamp: '2026-11-29T12:05:00+0000', likeCount: 1, mediaId: 'media-9' });
    expect(paramsOf(calls[0] ?? {}).get('fields')).toContain('mentioned_comment.comment_id(comment-9)');
  });

  it('replies to a mention in the piece or inside the comment', async () => {
    const { calls, fetcher } = fetchSequence([{ id: 'comment-10' }, { id: 'comment-11' }]);
    const client = new GraphClient({ fetcher });
    const inPiece = await client.replyToMention(account, 'media-9', 'Gracias');
    await client.replyToMention(account, 'media-9', 'Gracias', 'comment-9');
    expect(inPiece.id).toBe('comment-10');
    expect(String(calls[0]?.url)).toContain('/ig-1/mentions');
    expect(calls[0]?.init?.method).toBe('POST');
    const body = calls[0]?.init?.body as URLSearchParams;
    expect(body.get('media_id')).toBe('media-9');
    expect(body.get('message')).toBe('Gracias');
    expect(body.get('comment_id')).toBeNull();
    expect((calls[1]?.init?.body as URLSearchParams).get('comment_id')).toBe('comment-9');
  });

  it('fails first and clearly when the mention is not there', async () => {
    const { fetcher } = fetchSequence([{ id: 'ig-1' }]);
    await expect(new GraphClient({ fetcher }).getMentionedMedia(account, 'media-9')).rejects.toMatchObject({ code: 'NOT_FOUND', retryable: false });
  });
});

describe('Graph hashtags', () => {
  it('searches a hashtag id with the account and the bare name', async () => {
    const { calls, fetcher } = fetchSequence([{ data: [{ id: '17841563734020526' }] }]);
    const hashtag = await new GraphClient({ fetcher }).searchHashtag(account, 'cafe');
    expect(hashtag).toEqual({ id: '17841563734020526' });
    expect(String(calls[0]?.url)).toContain('/ig_hashtag_search');
    expect(paramsOf(calls[0] ?? {}).get('user_id')).toBe('ig-1');
    expect(paramsOf(calls[0] ?? {}).get('q')).toBe('cafe');
  });

  it('maps the hashtag permission failure to PERMISSION', async () => {
    const { fetcher } = fetchSequence([{ error: { message: '(#10) Application does not have permission for this action', code: 10 } }], [403]);
    await expect(new GraphClient({ fetcher }).searchHashtag(account, 'cafe')).rejects.toMatchObject({ code: 'PERMISSION', retryable: false });
  });

  it('gives NOT_FOUND when Meta returns no hashtag id', async () => {
    const { fetcher } = fetchSequence([{ data: [] }]);
    await expect(new GraphClient({ fetcher }).searchHashtag(account, 'sinresultados')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('reads the hashtag name and its public media, deduplicating the repeated cursor', async () => {
    const { calls, fetcher } = fetchSequence([
      { id: 'hashtag-1', name: 'cafe' },
      {
        data: [{ id: 'public-1', caption: 'Un café', media_type: 'IMAGE', permalink: 'https://www.instagram.com/p/CCC/', like_count: 4, comments_count: 1 }],
        paging: { cursors: { after: 'SAME' } },
      },
      { data: [{ id: 'public-1' }], paging: { cursors: { after: 'SAME' } } },
    ]);
    const client = new GraphClient({ fetcher });
    expect(await client.getHashtag(account, 'hashtag-1')).toEqual({ id: 'hashtag-1', name: 'cafe' });
    const media = await client.listHashtagMedia(account, 'hashtag-1', 'recent', 5);
    expect(media).toEqual([{ id: 'public-1', caption: 'Un café', mediaType: 'IMAGE', permalink: 'https://www.instagram.com/p/CCC/', likeCount: 4, commentsCount: 1 }]);
    expect(String(calls[1]?.url)).toContain('/hashtag-1/recent_media');
    expect(paramsOf(calls[1] ?? {}).get('user_id')).toBe('ig-1');
    expect(paramsOf(calls[1] ?? {}).get('limit')).toBe('5');
    expect(calls).toHaveLength(3);
  });

  it('lists the hashtags occupying the 7-day window', async () => {
    const { calls, fetcher } = fetchSequence([{ data: [{ id: 'hashtag-1' }, { id: 'hashtag-2' }, { name: 'sin id' }] }]);
    const hashtags = await new GraphClient({ fetcher }).listRecentlySearchedHashtags(account, 5);
    expect(hashtags).toEqual([{ id: 'hashtag-1' }, { id: 'hashtag-2' }]);
    expect(String(calls[0]?.url)).toContain('/ig-1/recently_searched_hashtags');
    expect(paramsOf(calls[0] ?? {}).get('limit')).toBe('5');
  });
});

describe('tags, mentions and hashtags use cases', () => {
  it('strips the # of the query and rejects an empty one', async () => {
    const { gateway, resolver } = setup();
    gateway.lastHashtagSearch = undefined;
    expect(await new SearchHashtag(gateway, resolver).execute('/p', ' #cafe ')).toEqual({ id: 'hashtag-cafe' });
    expect(gateway.lastHashtagSearch).toBe('cafe');
    await expect(new SearchHashtag(gateway, resolver).execute('/p', ' # ')).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('explains the 30-hashtag limit and stops retrying when the window is full', async () => {
    const { gateway, resolver } = setup();
    gateway.searchHashtag = async () => {
      throw new PublicationError('(#4) Application request limit reached', { code: 'RATE_LIMIT', retryable: true, status: 400 });
    };
    gateway.recentlySearched = Array.from({ length: 30 }, (_, index) => ({ id: String(index) }));
    const error = (await new SearchHashtag(gateway, resolver).execute('/p', 'cafe').catch((thrown: unknown) => thrown)) as PublicationError;
    expect(error).toMatchObject({ code: 'RATE_LIMIT', retryable: false });
    expect(error.message).toContain('30');
    expect(error.message).toContain('7 days');
  });

  it('keeps the original error when there are still free hashtag slots', async () => {
    const { gateway, resolver } = setup();
    gateway.searchHashtag = async () => {
      throw new PublicationError('(#4) Application request limit reached', { code: 'RATE_LIMIT', retryable: true, status: 400 });
    };
    gateway.recentlySearched = [{ id: 'hashtag-1' }];
    await expect(new SearchHashtag(gateway, resolver).execute('/p', 'cafe')).rejects.toMatchObject({ code: 'RATE_LIMIT', retryable: true, message: '(#4) Application request limit reached' });
  });

  it('names the Public Content Access feature on a permission failure', async () => {
    const { gateway, resolver } = setup();
    gateway.searchHashtag = async () => {
      throw new PublicationError('(#10) permission', { code: 'PERMISSION', retryable: false, status: 403, subcode: 10 });
    };
    const error = (await new SearchHashtag(gateway, resolver).execute('/p', 'cafe').catch((thrown: unknown) => thrown)) as PublicationError;
    expect(error).toMatchObject({ code: 'PERMISSION', retryable: false, subcode: 10 });
    expect(error.message).toContain('Instagram Public Content Access');
  });

  it('validates hashtag id, feed and limit before touching the account', async () => {
    const { gateway, resolver } = setup();
    await expect(new GetHashtag(gateway, resolver).execute('/p', ' ')).rejects.toMatchObject({ message: 'hashtag_id is required' });
    await expect(new ListHashtagMedia(gateway, resolver).execute('/p', 'hashtag-1', 'mid' as never)).rejects.toMatchObject({ message: 'feed must be top or recent' });
    await expect(new ListHashtagMedia(gateway, resolver).execute('/p', 'hashtag-1', 'top', undefined, 51)).rejects.toMatchObject({ message: 'limit must be an integer between 1 and 50' });
    await expect(new ListRecentlySearchedHashtags(gateway, resolver).execute('/p', undefined, 31)).rejects.toMatchObject({ message: 'limit must be an integer between 1 and 30' });
    await expect(new ListTags(gateway, resolver).execute('/p', undefined, 101)).rejects.toMatchObject({ message: 'limit must be an integer between 1 and 100' });
    expect(gateway.lastHashtagMedia).toBeUndefined();
  });

  it('requires the ids of a mention and the text of a reply', async () => {
    const { gateway, resolver } = setup();
    await expect(new GetMentionedMedia(gateway, resolver).execute('/p', '')).rejects.toMatchObject({ message: 'media_id is required' });
    await expect(new GetMentionedComment(gateway, resolver).execute('/p', ' ')).rejects.toMatchObject({ message: 'comment_id is required' });
    await expect(new ReplyToMention(gateway, resolver).execute('/p', 'media-9', '   ')).rejects.toMatchObject({ message: 'text is required' });
    expect(gateway.mentionReplies).toEqual([]);
  });

  it('replies to a mention with and without a comment id', async () => {
    const { gateway, resolver } = setup();
    const reply = await new ReplyToMention(gateway, resolver).execute('/p', ' media-9 ', ' Gracias ', '  ');
    expect(reply.text).toBe('Gracias');
    expect(gateway.lastMentionReply).toEqual({ mediaId: 'media-9', message: 'Gracias', commentId: undefined });
    await new ReplyToMention(gateway, resolver).execute('/p', 'media-9', 'Gracias', 'comment-9');
    expect(gateway.lastMentionReply).toEqual({ mediaId: 'media-9', message: 'Gracias', commentId: 'comment-9' });
  });

  it('lists tags and the recently searched hashtags without writing anything', async () => {
    const { gateway, resolver } = setup();
    gateway.tags = [{ id: 'tag-1', permalink: 'https://www.instagram.com/p/AAA/', caption: 'Con @test', username: 'otra_cuenta' }];
    gateway.recentlySearched = [{ id: 'hashtag-1' }, { id: 'hashtag-2' }];
    expect(await new ListTags(gateway, resolver).execute('/p', undefined, 5)).toHaveLength(1);
    expect(await new ListRecentlySearchedHashtags(gateway, resolver).execute('/p', undefined, 5)).toHaveLength(2);
  });
});

describe('mentions, tags and hashtags routes', () => {
  it('serves every read and the mention reply', async () => {
    const gateway = new MemoryGateway(account);
    gateway.tags = [{ id: 'tag-1', permalink: 'https://www.instagram.com/p/AAA/', caption: 'Con @test' }];
    gateway.recentlySearched = [{ id: 'hashtag-1' }];

    const tags = await call('GET', '/v1/tags?project=/p&limit=5', gateway);
    expect(tags.status).toBe(200);
    expect(await tags.json()).toEqual(gateway.tags);

    const mentionedMedia = await call('GET', '/v1/mentions/media/media-9?project=/p', gateway);
    expect(mentionedMedia.status).toBe(200);
    expect(await mentionedMedia.json()).toMatchObject({ id: 'media-9', caption: '' });

    const mentionedComment = await call('GET', '/v1/mentions/comment/comment-9?project=/p', gateway);
    expect(mentionedComment.status).toBe(200);
    expect(await mentionedComment.json()).toMatchObject({ id: 'comment-9' });

    const replied = await call('POST', '/v1/mentions', gateway, { project: '/p', mediaId: 'media-9', text: 'Gracias' });
    expect(replied.status).toBe(200);
    expect(gateway.lastMentionReply).toEqual({ mediaId: 'media-9', message: 'Gracias', commentId: undefined });

    const search = await call('GET', '/v1/hashtags/search?project=/p&q=%23cafe', gateway);
    expect(search.status).toBe(200);
    expect(gateway.lastHashtagSearch).toBe('cafe');

    const recentlySearched = await call('GET', '/v1/hashtags/recently-searched?project=/p', gateway);
    expect(recentlySearched.status).toBe(200);
    expect(await recentlySearched.json()).toEqual([{ id: 'hashtag-1' }]);

    const hashtag = await call('GET', '/v1/hashtags/hashtag-1?project=/p', gateway);
    expect(hashtag.status).toBe(200);

    const media = await call('GET', '/v1/hashtags/hashtag-1/media?project=/p&feed=recent&limit=5', gateway);
    expect(media.status).toBe(200);
    expect(gateway.lastHashtagMedia).toEqual({ hashtagId: 'hashtag-1', feed: 'recent', limit: 5 });
  });

  it('answers 400 for a bad feed or a reply without text', async () => {
    const gateway = new MemoryGateway(account);
    const badFeed = await call('GET', '/v1/hashtags/hashtag-1/media?project=/p&feed=mid', gateway);
    expect(badFeed.status).toBe(400);
    expect(await badFeed.json()).toMatchObject({ error: 'feed must be top or recent', code: 'INVALID_REQUEST' });
    const emptyReply = await call('POST', '/v1/mentions', gateway, { project: '/p', mediaId: 'media-9', text: '  ' });
    expect(emptyReply.status).toBe(400);
    expect(await emptyReply.json()).toMatchObject({ error: 'text is required' });
    expect(gateway.mentionReplies).toEqual([]);
  });
});
