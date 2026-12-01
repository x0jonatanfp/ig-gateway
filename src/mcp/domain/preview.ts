import { createHash } from "node:crypto";
import type { PublicationType, UserTag } from "./media-rules.js";


export interface PreviewContent {
  project: string;
  media: readonly string[];
  type: PublicationType;
  caption: string;
  altText?: string;
  userTags?: readonly UserTag[];
  collaborators?: readonly string[];
  locationId?: string;
  shareToFeed?: boolean;
  coverUrl?: string;
  audioId?: string;
  audioVolume?: number;
  videoVolume?: number;
}

export function previewHash(content: PreviewContent): string {
  const canonical = {
    project: content.project,
    media: [...content.media],
    type: content.type,
    caption: content.caption,
    altText: content.altText ?? null,
    userTags: content.userTags ?? null,
    collaborators: content.collaborators ?? null,
    locationId: content.locationId ?? null,
    shareToFeed: content.shareToFeed ?? null,
    coverUrl: content.coverUrl ?? null,
    audioId: content.audioId ?? null,
    audioVolume: content.audioVolume ?? null,
    videoVolume: content.videoVolume ?? null,
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export function previewIdFrom(hash: string): string {
  return `pv-${hash.slice(0, 16)}`;
}

export function idempotencyKeyFrom(hash: string): string {
  return `ig-mcp-${hash.slice(0, 32)}`;
}
