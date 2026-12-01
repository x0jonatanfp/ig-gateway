export const MAX_UNIQUE_HASHTAGS = 30;

export const MAX_HASHTAG_MEDIA_LIMIT = 50;

export type HashtagFeed = 'top' | 'recent';

export interface Hashtag {
  id: string;
  name?: string;
}

export interface HashtagMedia {
  id: string;
  caption?: string;
  mediaType?: string;
  mediaUrl?: string;
  permalink?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}
