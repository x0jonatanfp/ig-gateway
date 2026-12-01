export interface MediaDetail {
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

export interface MediaChild {
  id: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

export interface LiveMedia {
  id: string;
  mediaType?: string;
  mediaProductType?: string;
  permalink?: string;
  timestamp?: string;
  username?: string;
}
