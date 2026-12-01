export interface MentionedMedia {
  id: string;
  caption: string;
  mediaType?: string;
  mediaUrl?: string;
  username?: string;
  timestamp?: string;
  likeCount?: number;
  commentsCount?: number;
}

export interface MentionedComment {
  id: string;
  text: string;
  timestamp?: string;
  likeCount?: number;
  mediaId?: string;
}
