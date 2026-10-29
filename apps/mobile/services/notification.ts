import { API } from "./api";
import { IContest } from "./contest";
import { Logger } from "./logger";
import { ITransaction } from "./transaction";
import { PaginatedResult } from "@/types/apiResponse";

export type NotificationType =
  | "chat"
  | "contestrequest"
  | "contestwon"
  | "contestlost"
  | "conteststarted"
  | "contestdispute"
  | "contest_invite"
  | "referee_invite"
  | "contest_accepted"
  | "contest_declined"
  | "contest_cancelled"
  | "escrow_refund"
  | "transactiondeposit"
  | "transactionwithdraw"
  | "transactionwithdrawfailed";

export interface INotification {
  id: string;
  userId: string;
  header: string;
  info: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;

  contestId?: string;
  transactionId?: string;
  /**
   * Chat notifications only: the peer who sent the message. The tap routes to
   * `chatRoute(senderId)`. Absent on rows created before the column existed,
   * so the row falls back to the chats list instead of a dead route.
   */
  senderId?: string;
  contest?: IContest | null;
  transaction?: ITransaction | null;
  
  // Legacy fields (if any remain in use elsewhere)
  disputeHandlerId?: number;
  disputeHandler?: string;
}

export class NotificationService {
  static getNotification = (page: number, limit: number = 20): Promise<PaginatedResult<INotification>> => {
    return API.GET(`/notifications?page=${page}&limit=${limit}`)
      .then(async (response) => {
        if (response.success && response.data) {
          return response.data as PaginatedResult<INotification>;
        }
        return {
          data: [],
          meta: { total: 0, perPage: limit, currentPage: page, lastPage: 0, from: null, to: null },
          links: { first: 1, last: 0, prev: null, next: null }
        } as PaginatedResult<INotification>;
      })
      .catch((e) => {
        Logger.error(e);
        return {
          data: [],
          meta: { total: 0, perPage: limit, currentPage: page, lastPage: 0, from: null, to: null },
          links: { first: 1, last: 0, prev: null, next: null }
        } as PaginatedResult<INotification>;
      });
  };

  static deleteNotification = (id: string) => {
    return API.DELETE(`/notifications/${id}`)
      .then(async (response) => {
        if (response.success) {
          Logger.info("Notification deleted");
          return;
        }
        return;
      })
      .catch((e) => {
        Logger.error(e);
        return;
      });
  };

  static markAsRead = (id: string) => {
    return API.PATCH(`/notifications/${id}/read`, {})
      .then(async (response) => {
        if (response.success) {
          return true;
        }
        return false;
      })
      .catch((e) => {
        Logger.error(e);
        return false;
      });
  };
}
