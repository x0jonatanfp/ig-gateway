export interface CollaborationInvite {
  mediaId: string;
  mediaOwnerUsername?: string;
  caption?: string;
  mediaUrl?: string;
}

export interface CollaborativeMedia {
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

export interface Collaborator {
  id: string;
  username?: string;
  inviteStatus?: string;
}

export interface CollaborationInviteAnswer {
  mediaId: string;
  accepted: boolean;
  success: boolean;
}

export const DEFAULT_COLLABORATION_LIMIT = 25;
export const MAX_COLLABORATION_LIMIT = 100;
