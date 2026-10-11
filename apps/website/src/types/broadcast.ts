export type BroadcastStatus =
  | 'scheduled'
  | 'sending'
  | 'sent'
  | 'partial'
  | 'failed'
  | 'cancelled';

export type RecipientStatus = 'queued' | 'sent' | 'failed' | 'pruned';

export type AudienceSegment =
  | 'all'
  | 'openToContest'
  | 'onlineNow'
  | 'playersOnly';

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  segment: AudienceSegment;
  pickedUserIds: string[];
  status: BroadcastStatus;
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface BroadcastRecipient {
  id: string;
  broadcastId: string;
  userId: string;
  status: RecipientStatus;
  receiptId: string | null;
  error: string | null;
  receiptCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  total: number;
  perPage: number;
  currentPage: number;
  lastPage: number;
  from: number | null;
  to: number | null;
}

export interface PaginatedBroadcasts {
  data: Broadcast[];
  meta: PaginationMeta;
}

export interface PaginatedBroadcastRecipients {
  data: BroadcastRecipient[];
  meta: PaginationMeta;
}

export interface AudienceUser {
  id: string;
  username: string | null;
  firstname: string;
  lastname: string;
  image: string | null;
  isOnline: boolean;
  openToContest: boolean;
}

export interface PaginatedAudienceUsers {
  data: AudienceUser[];
  meta: PaginationMeta;
}

export interface BroadcastFilters {
  page?: number;
  perPage?: number;
  search?: string;
}

export interface RecipientCountFilters {
  segment?: AudienceSegment;
  userIds?: string[];
}

export interface AudienceUserFilters {
  page?: number;
  perPage?: number;
  search?: string;
}

export interface CreateBroadcastInput {
  title: string;
  body: string;
  imageUrl?: string;
  segment: AudienceSegment;
  userIds?: string[];
  scheduledAt?: string;
}

export interface BroadcastImageUploadResult {
  url: string;
  publicId: string;
}
