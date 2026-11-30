// Única fuente de verdad: añadir un parámetro aquí obliga a tocar el esquema y su caso de uso.

export interface ActionParamSpec {
  required: readonly string[];
  optional: readonly string[];
  /** Incluye la escritura en seco. */
  writes: boolean;
}

export const ACTION_PARAMS: Record<string, ActionParamSpec> = {
  check: { required: [], optional: ["project"], writes: false },
  quota: { required: [], optional: ["project"], writes: false },
  media: { required: [], optional: ["project", "limit"], writes: false },
  media_detail: { required: ["media_id"], optional: ["project"], writes: false },
  media_children: { required: ["media_id"], optional: ["project"], writes: false },
  live_media: { required: [], optional: ["project", "limit"], writes: false },
  media_collaborators: {
    required: ["media_id"],
    optional: ["project"],
    writes: false,
  },
  collaboration_invites: {
    required: [],
    optional: ["project", "limit"],
    writes: false,
  },
  collaborative_media: {
    required: [],
    optional: ["project", "limit"],
    writes: false,
  },
  audio: {
    required: [],
    optional: ["project", "audio_type", "search_query", "limit"],
    writes: false,
  },
  audio_asset: { required: ["audio_id"], optional: ["project"], writes: false },
  insights: {
    required: [],
    optional: [
      "project",
      "media_id",
      "metrics",
      "period",
      "breakdown",
      "metric_type",
      "timeframe",
    ],
    writes: false,
  },
  active_hours: { required: [], optional: ["project", "timezone"], writes: false },
  comments: { required: ["media_id"], optional: ["project"], writes: false },
  replies: { required: ["comment_id"], optional: ["project"], writes: false },
  stories: { required: [], optional: ["project", "limit"], writes: false },
  tags: { required: [], optional: ["project", "limit"], writes: false },
  mentioned_media: {
    required: ["media_id"],
    optional: ["project"],
    writes: false,
  },
  mentioned_comment: {
    required: ["comment_id"],
    optional: ["project"],
    writes: false,
  },
  reply_to_mention: {
    required: ["media_id", "text"],
    optional: ["project", "comment_id", "confirm"],
    writes: true,
  },
  respond_collaboration_invite: {
    required: ["media_id", "accept"],
    optional: ["project", "confirm"],
    writes: true,
  },
  like: {
    required: [],
    optional: ["project", "media_id", "comment_id", "confirm"],
    writes: true,
  },
  unlike: {
    required: [],
    optional: ["project", "media_id", "comment_id", "confirm"],
    writes: true,
  },
  hashtag_search: { required: ["query"], optional: ["project"], writes: false },
  hashtag: { required: ["hashtag_id"], optional: ["project"], writes: false },
  hashtag_media: {
    required: ["hashtag_id"],
    optional: ["project", "feed", "limit"],
    writes: false,
  },
  recently_searched_hashtags: {
    required: [],
    optional: ["project", "limit"],
    writes: false,
  },
  discover: {
    required: ["username"],
    optional: ["project", "limit"],
    writes: false,
  },
  publication_status: { required: ["id"], optional: [], writes: false },
  publish_preview: {
    required: ["media"],
    optional: [
      "project",
      "type",
      "caption",
      "alt_text",
      "user_tags",
      "collaborators",
      "location_id",
      "share_to_feed",
      "cover_url",
      "audio_id",
      "audio_volume",
      "video_volume",
    ],
    writes: true,
  },
  publish: {
    required: ["media", "preview_id"],
    optional: [
      "project",
      "type",
      "caption",
      "alt_text",
      "user_tags",
      "collaborators",
      "location_id",
      "share_to_feed",
      "cover_url",
      "audio_id",
      "audio_volume",
      "video_volume",
      "confirm",
    ],
    writes: true,
  },
  reply_comment: {
    required: ["media_id", "text"],
    optional: ["project", "confirm"],
    writes: true,
  },
  hide_comment: {
    required: ["comment_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
  unhide_comment: {
    required: ["comment_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
  delete_comment: {
    required: ["comment_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
  open_comments: {
    required: ["media_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
  close_comments: {
    required: ["media_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
  reply_to_comment: {
    required: ["comment_id", "text"],
    optional: ["project", "confirm"],
    writes: true,
  },
  delete_media: {
    required: ["media_id"],
    optional: ["project", "confirm"],
    writes: true,
  },
};

export const VALID_ACTIONS: readonly string[] = Object.keys(ACTION_PARAMS);

export function actionParamList(action: string): string[] {
  const spec = ACTION_PARAMS[action];
  if (!spec) return [];
  return [...spec.required, ...spec.optional];
}
