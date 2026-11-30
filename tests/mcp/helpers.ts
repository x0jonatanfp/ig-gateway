import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import type { UseCaseDeps } from "../../src/mcp/application/context.js";
import { createPreviewRegistry } from "../../src/mcp/application/preview-registry.js";
import type { IgGatewayPort } from "../../src/mcp/domain/ig-gateway-port.js";

const dirs: string[] = [];

/** Fichero real en un directorio temporal: la validación usa stat de verdad. */
export function tempMedia(name = "pieza.png"): string {
  const dir = mkdtempSync(join(tmpdir(), "ig-mcp-media-"));
  dirs.push(dir);
  const path = join(dir, name);
  writeFileSync(path, "fake-image");
  return path;
}

export function cleanupTempMedia(): void {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function createFakeGateway() {
  return {
    checkAccount: vi.fn(async () => ({
      id: "10000000000000001",
      username: "example_studio",
      name: "Example Studio",
      followersCount: 8,
      mediaCount: 15,
      website: "https://www.example.com/studio",
      calls: {
        callsLastHour: 19,
        callsLastMinute: 2,
        maxCallsPerMinute: 30,
      },
    })),
    getQuota: vi.fn(async () => ({
      quotaUsage: 1,
      quotaTotal: 100,
      quotaRemaining: 99,
      quotaDuration: 86_400,
    })),
    listMedia: vi.fn(async () => [
      {
        id: "20000000000000002",
        permalink: "https://www.instagram.com/p/EXAMPLE/",
        caption: "La próxima foto de este feed puede ser la tuya.",
        mediaType: "CAROUSEL_ALBUM",
        timestamp: "2026-11-09T14:37:35+0000",
      },
    ]),
    searchAudio: vi.fn(async () => [
      {
        audioId: "403060247990261",
        title: "Example Song",
        displayArtist: "Example Artist",
        audioType: "music",
        durationMs: 153_760,
        previewUrl: "https://www.instagram.com/reels/audio/403060247990261/",
      },
    ]),
    getInsights: vi.fn(async () => [
      { name: "reach", values: [{ value: 120 }] },
      {
        name: "likes",
        values: [{ value: 8, endTime: "2026-11-09T08:00:00+0000" }],
      },
    ]),
    getActiveHours: vi.fn(async () => ({
      timeZone: "Europe/Madrid",
      days: 27,
      hours: Array.from({ length: 24 }, (_, hour) => ({ hour, average: hour === 21 ? 62.4 : 40 })),
      peak: [
        { hour: 21, average: 62.4 },
        { hour: 0, average: 40 },
        { hour: 1, average: 40 },
      ],
    })),
    getPublication: vi.fn(async () => ({
      id: "publication-1797",
      type: "photo",
      status: "published",
      remoteId: "1797",
      idempotencyKey: "ig-mcp-abc",
      createdAt: "2026-11-09T15:00:00.000Z",
      caption: "Hola",
    })),
    discoverAccount: vi.fn(async () => ({
      username: "example_brand",
      name: "Example Brand",
      biography: "Example brand",
      followersCount: 10_000,
      mediaCount: 100,
      media: [
        {
          id: "30000000000000003",
          permalink: "https://www.instagram.com/reel/EXAMPLE/",
          caption: "Example caption",
          mediaType: "VIDEO",
          thumbnailUrl: "https://cdn.example/thumb.jpg",
          timestamp: "2026-10-03T15:33:53+0000",
          likeCount: 500,
          commentsCount: 20,
        },
      ],
    })),
    listComments: vi.fn(async () => [
      {
        id: "comment-1",
        username: "alguien",
        text: "Qué bonito",
        createdAt: "2026-11-09T10:00:00+0000",
      },
    ]),
    replyComment: vi.fn(async () => ({ id: "comment-2", text: "Gracias" })),
    replyToComment: vi.fn(async () => ({ id: "comment-3", text: "Gracias" })),
    hideComment: vi.fn(async () => ({ id: "comment-1", hidden: true })),
    unhideComment: vi.fn(async () => ({ id: "comment-1", hidden: false })),
    deleteComment: vi.fn(async () => ({ id: "comment-1" })),
    setComments: vi.fn(async () => ({ id: "20000000000000002" })),
    deleteMedia: vi.fn(async () => ({ id: "20000000000000002", deleted: true })),
    listStories: vi.fn(async () => [
      {
        id: "40000000000000004",
        mediaType: "VIDEO",
        mediaProductType: "STORY",
        permalink: "https://www.instagram.com/stories/example_studio/EXAMPLE/",
        timestamp: "2026-11-30T09:00:00+0000",
        thumbnailUrl: "https://cdn.example/story.jpg",
      },
    ]),
    listReplies: vi.fn(async () => [
      {
        id: "comment-2",
        username: "example_studio",
        text: "Gracias",
        createdAt: "2026-11-30T10:00:00+0000",
      },
    ]),
    listTags: vi.fn(async () => [
      {
        id: "50000000000000005",
        permalink: "https://www.instagram.com/p/TAGGED/",
        caption: "Con @example_studio",
        mediaType: "IMAGE",
        timestamp: "2026-11-29T12:00:00+0000",
        username: "otra_cuenta",
      },
    ]),
    getMentionedMedia: vi.fn(async () => ({
      id: "50000000000000005",
      caption: "Gracias @example_studio",
      mediaType: "IMAGE",
      mediaUrl: "https://cdn.example/mention.jpg",
      username: "otra_cuenta",
      timestamp: "2026-11-29T12:00:00+0000",
      likeCount: 12,
      commentsCount: 3,
    })),
    getMentionedComment: vi.fn(async () => ({
      id: "comment-9",
      text: "Con @example_studio",
      timestamp: "2026-11-29T12:05:00+0000",
      likeCount: 1,
      mediaId: "50000000000000005",
    })),
    replyToMention: vi.fn(async () => ({ id: "comment-10", text: "Gracias" })),
    searchHashtag: vi.fn(async () => ({ id: "17841563734020526" })),
    getHashtag: vi.fn(async () => ({
      id: "17841563734020526",
      name: "example",
    })),
    listHashtagMedia: vi.fn(async () => [
      {
        id: "60000000000000006",
        caption: "Pieza del hashtag",
        mediaType: "IMAGE",
        permalink: "https://www.instagram.com/p/HASHTAG/",
        timestamp: "2026-11-29T09:00:00+0000",
        likeCount: 40,
        commentsCount: 2,
      },
    ]),
    listRecentlySearchedHashtags: vi.fn(async () => [
      { id: "17841563734020526" },
      { id: "17841563734020527" },
    ]),
    getMedia: vi.fn(async () => ({
      id: "20000000000000002",
      mediaType: "CAROUSEL_ALBUM",
      mediaProductType: "FEED",
      permalink: "https://www.instagram.com/p/EXAMPLE/",
      caption: "La próxima foto de este feed puede ser la tuya.",
      timestamp: "2026-11-09T14:37:35+0000",
      username: "example_studio",
      likeCount: 12,
      commentsCount: 3,
      isCommentEnabled: true,
    })),
    listMediaChildren: vi.fn(async () => [
      {
        id: "21000000000000001",
        mediaType: "IMAGE",
        mediaUrl: "https://cdn.example/child-1.jpg",
      },
      {
        id: "21000000000000002",
        mediaType: "VIDEO",
        mediaUrl: "https://cdn.example/child-2.mp4",
      },
    ]),
    listLiveMedia: vi.fn(async () => [
      {
        id: "70000000000000007",
        mediaType: "VIDEO",
        mediaProductType: "LIVE",
        permalink: "https://www.instagram.com/example_studio/live/",
      },
    ]),
    getAudioAsset: vi.fn(async () => ({
      audioId: "403060247990261",
      title: "Example Song",
      displayArtist: "Example Artist",
      audioType: "music",
      durationMs: 153_760,
      previewUrl: "https://www.instagram.com/reels/audio/403060247990261/",
    })),
    listCollaborationInvites: vi.fn(async () => [
      {
        mediaId: "30000000000000003",
        mediaOwnerUsername: "example_brand",
        caption: "Colabora con nosotros",
      },
    ]),
    respondToCollaborationInvite: vi.fn(
      async (_project: string, mediaId: string, accept: boolean) => ({
        mediaId,
        accepted: accept,
        success: true,
      }),
    ),
    listCollaborativeMedia: vi.fn(async () => [
      {
        id: "31000000000000003",
        permalink: "https://www.instagram.com/p/COLLAB/",
        caption: "Colaboración",
        mediaType: "IMAGE",
        username: "example_brand",
        timestamp: "2026-11-20T10:00:00+0000",
        likeCount: 90,
        commentsCount: 4,
      },
    ]),
    listCollaborators: vi.fn(async () => [
      { id: "32000000000000001", username: "example_studio", inviteStatus: "Accepted" },
      { id: "32000000000000002", username: "example_brand", inviteStatus: "Pending" },
    ]),
    setLike: vi.fn(
      async (
        _project: string,
        target: { mediaId?: string; commentId?: string },
        liked: boolean,
      ) => ({
        target: target.commentId === undefined ? "media" : "comment",
        id: target.commentId ?? target.mediaId ?? "",
        liked,
        success: true,
      }),
    ),
    publish: vi.fn(async (input: { dryRun: boolean; type: string }) => ({
      id: input.dryRun ? "dry-run-1794236399481" : "publication-1797",
      status: input.dryRun ? "created" : "published",
      type: input.type,
      caption: "Hola",
      mediaIds: ["m-1"],
      ...(input.dryRun ? {} : { remoteId: "1797" }),
    })),
  };
}

export type FakeGateway = ReturnType<typeof createFakeGateway>;

export function makeDeps(
  gateway: FakeGateway = createFakeGateway(),
  overrides: Partial<UseCaseDeps> = {},
): UseCaseDeps {
  return {
    gateway: gateway as unknown as IgGatewayPort,
    previews: createPreviewRegistry(),
    mediaFiles: { kind: async () => "file" },
    defaultProject: "/proyecto",
    ...overrides,
  };
}
