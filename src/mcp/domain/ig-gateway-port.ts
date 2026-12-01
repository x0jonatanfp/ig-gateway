import type { PublicationType, UserTag } from "./media-rules.js";


export interface ToolOutcome {
  success: boolean;
  text: string;
}

export interface AccountCheck {
  id: string;
  username: string;
  tokenFingerprint?: string;
  name?: string;
  accountType?: string;
  mediaCount?: number;
  followersCount?: number;
  biography?: string;
  website?: string;
  capabilities?: readonly string[];
  calls?: {
    callsLastHour: number;
    callsLastMinute: number;
    maxCallsPerMinute: number;
  };
}

export interface QuotaStatus {
  quotaUsage: number;
  quotaTotal: number;
  quotaRemaining: number;
  quotaDuration?: number;
}

export interface MediaSummary {
  id: string;
  permalink: string;
  caption: string;
  mediaType?: string;
  timestamp?: string;
}

export interface PublicationRecord {
  id: string;
  accountId?: string;
  mediaIds?: readonly string[];
  type?: string;
  caption?: string;
  status?: string;
  remoteId?: string;
  recovered?: boolean;
  idempotencyKey?: string;
  createdAt?: string;
  errorCode?: string;
}

export interface DiscoveredMedia {
  id: string;
  permalink: string;
  caption: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

export interface DiscoveredAccount {
  username: string;
  name?: string;
  biography?: string;
  website?: string;
  profilePictureUrl?: string;
  followersCount?: number;
  mediaCount?: number;
  media?: readonly DiscoveredMedia[];
}

export interface InsightValue {
  value: number;
  endTime?: string;
}

export interface InsightRecord {
  name: string;
  values: readonly InsightValue[];
  breakdown?: {
    dimensionKeys: readonly string[];
    results: readonly {
      dimensionValues: readonly string[];
      value: number;
    }[];
  };
}

export interface InsightsQueryInput {
  metrics?: string;
  period?: string;
  breakdown?: string;
  metricType?: "time_series" | "total_value";
  timeframe?: string;
}

export interface ActiveHoursRecord {
  timeZone: string;
  days: number;
  hours: readonly { hour: number; average: number }[];
  peak: readonly { hour: number; average: number }[];
}

export interface MediaDetailRecord {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  shortcode?: string;
  caption?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  timestamp?: string;
  username?: string;
  likeCount?: number;
  commentsCount?: number;
  totalLikeCount?: number;
  totalCommentsCount?: number;
  altText?: string;
  isCommentEnabled?: boolean;
}

export interface MediaChildRecord {
  id: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

export interface LiveMediaRecord {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  username?: string;
}

export interface CollaborationInviteRecord {
  mediaId: string;
  mediaOwnerUsername?: string;
  caption?: string;
  mediaUrl?: string;
}

export interface CollaborativeMediaRecord {
  id: string;
  permalink?: string;
  caption?: string;
  mediaType?: string;
  mediaProductType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  username?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

export interface CollaboratorRecord {
  id: string;
  username?: string;
  inviteStatus?: string;
}

export interface CollaborationAnswerRecord {
  mediaId: string;
  accepted: boolean;
  success: boolean;
}

export interface LikeRecord {
  target: "media" | "comment";
  id: string;
  liked: boolean;
  success: boolean;
}

export interface AudioTrackRecord {
  audioId: string;
  title?: string;
  displayArtist?: string;
  username?: string;
  audioType?: string;
  durationMs?: number;
  previewUrl?: string;
  coverArtworkUri?: string;
}

export interface CommentRecord {
  id: string;
  text?: string;
  username?: string;
  createdAt?: string;
  hidden?: boolean;
}

export interface StoryRecord {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

export interface TaggedMediaRecord {
  id: string;
  permalink: string;
  caption?: string;
  mediaType?: string;
  timestamp?: string;
  username?: string;
}

export interface MentionedMediaRecord {
  id: string;
  caption: string;
  mediaType?: string;
  mediaUrl?: string;
  username?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

export interface MentionedCommentRecord {
  id: string;
  text: string;
  timestamp?: string;
  likeCount?: number;
  mediaId?: string;
}

export interface HashtagRecord {
  id: string;
  name?: string;
}

export interface HashtagMediaRecord {
  id: string;
  caption?: string;
  mediaType?: string;
  mediaUrl?: string;
  permalink?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

export interface DeletedMediaRecord {
  id: string;
  deleted: boolean;
}

export interface PublishRequestInput {
  project: string;
  media: readonly string[];
  type: PublicationType;
  caption: string;
  idempotencyKey?: string;
  dryRun: boolean;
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

export interface IgGatewayPort {
  checkAccount(project: string): Promise<AccountCheck>;
  getQuota(project: string): Promise<QuotaStatus>;
  listMedia(project: string, limit?: number): Promise<readonly MediaSummary[]>;
  searchAudio(
    project: string,
    audioType: string,
    searchQuery?: string,
    limit?: number,
  ): Promise<readonly AudioTrackRecord[]>;
  getInsights(
    project: string,
    mediaId?: string,
    query?: InsightsQueryInput,
  ): Promise<readonly InsightRecord[]>;
  getMedia(project: string, mediaId: string): Promise<MediaDetailRecord>;
  listMediaChildren(
    project: string,
    mediaId: string,
  ): Promise<readonly MediaChildRecord[]>;
  listLiveMedia(
    project: string,
    limit?: number,
  ): Promise<readonly LiveMediaRecord[]>;
  getAudioAsset(project: string, audioId: string): Promise<AudioTrackRecord>;
  listCollaborationInvites(
    project: string,
    limit?: number,
  ): Promise<readonly CollaborationInviteRecord[]>;
  respondToCollaborationInvite(
    project: string,
    mediaId: string,
    accept: boolean,
  ): Promise<CollaborationAnswerRecord>;
  listCollaborativeMedia(
    project: string,
    limit?: number,
  ): Promise<readonly CollaborativeMediaRecord[]>;
  listCollaborators(
    project: string,
    mediaId: string,
  ): Promise<readonly CollaboratorRecord[]>;
  setLike(
    project: string,
    target: { mediaId?: string; commentId?: string },
    liked: boolean,
  ): Promise<LikeRecord>;
  getActiveHours(project: string, timezone?: string): Promise<ActiveHoursRecord>;
  getPublication(id: string): Promise<PublicationRecord>;
  discoverAccount(
    project: string,
    username: string,
    limit?: number,
  ): Promise<DiscoveredAccount>;
  listComments(
    project: string,
    mediaId: string,
  ): Promise<readonly CommentRecord[]>;
  replyComment(
    project: string,
    mediaId: string,
    text: string,
  ): Promise<CommentRecord>;
  hideComment(project: string, commentId: string): Promise<CommentRecord>;
  unhideComment(project: string, commentId: string): Promise<CommentRecord>;
  deleteComment(project: string, commentId: string): Promise<CommentRecord>;
  setComments(
    project: string,
    mediaId: string,
    enabled: boolean,
  ): Promise<CommentRecord>;
  deleteMedia(project: string, mediaId: string): Promise<DeletedMediaRecord>;
  listStories(project: string, limit?: number): Promise<readonly StoryRecord[]>;
  listReplies(
    project: string,
    commentId: string,
  ): Promise<readonly CommentRecord[]>;
  replyToComment(
    project: string,
    commentId: string,
    text: string,
  ): Promise<CommentRecord>;
  listTags(
    project: string,
    limit?: number,
  ): Promise<readonly TaggedMediaRecord[]>;
  getMentionedMedia(
    project: string,
    mediaId: string,
  ): Promise<MentionedMediaRecord>;
  getMentionedComment(
    project: string,
    commentId: string,
  ): Promise<MentionedCommentRecord>;
  replyToMention(
    project: string,
    mediaId: string,
    text: string,
    commentId?: string,
  ): Promise<CommentRecord>;
  searchHashtag(project: string, query: string): Promise<HashtagRecord>;
  getHashtag(project: string, hashtagId: string): Promise<HashtagRecord>;
  listHashtagMedia(
    project: string,
    hashtagId: string,
    feed: string,
    limit?: number,
  ): Promise<readonly HashtagMediaRecord[]>;
  listRecentlySearchedHashtags(
    project: string,
    limit?: number,
  ): Promise<readonly HashtagRecord[]>;
  publish(input: PublishRequestInput): Promise<PublicationRecord>;
}

export interface MediaFileChecker {
  kind(path: string): Promise<"file" | "missing">;
}
