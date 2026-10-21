import { API } from "./api";

/**
 * The single canonical chat route-path builder. Both the in-app navigation
 * (profile Message CTA, ConversationRow) and the push deep-link handler import
 * this, so the typed route and the server push `data.url`
 * (`/(tabs)/mainApp/chat/<senderId>`, plan 04-04) cannot drift.
 */
export const CHAT_ROUTE_BASE = "/(tabs)/mainApp/chat";
export const chatRoute = (userId: string) => `${CHAT_ROUTE_BASE}/${userId}`;

export interface IChatCounterparty {
  id: string;
  username: string | null;
  image: string | null;
  isOnline: boolean;
}

export interface IConversation {
  id: string;
  counterparty: IChatCounterparty | null;
  lastMessageSnippet: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface IChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  /** Cloudinary secure URLs uploaded with the message (may be empty). */
  attachments?: string[];
  clientId: string | null;
  createdAt: string;
  sender?: { id: string; username: string | null; image: string | null };
}

/**
 * A locally-picked file ready for multipart upload. Mirrors the shape already
 * used by contest chat (`services/contest.ts#sendChatMessage`).
 */
export interface IChatAttachment {
  uri: string;
  type?: string;
  name?: string;
}

export interface IConversationsPage {
  data: IConversation[];
  meta: { nextCursor: string | null; hasNextPage: boolean };
}

export interface IMessagesPage {
  data: IChatMessage[];
  meta: { nextCursor: string | null; hasNextPage: boolean };
}

/**
 * Private-chat API wrapper (CHAT-01..05). All calls go through the central
 * `API` client (`@/services/api`) — never a new HTTP layer, never a hardcoded
 * URL. The response envelope (`{ success, message, data }`) is parsed by
 * `api.ts`; each method unwraps `data`.
 */
export class Chat {
  static findOrCreateConversation = async (
    userId: string,
  ): Promise<IConversation> => {
    const response = await API.POST("/chat/conversations", { userId });
    if (!response.success) {
      throw new Error(response.message || "Failed to start conversation");
    }
    return response.data as IConversation;
  };

  /**
   * READ-ONLY peer lookup: resolves `userId -> conversationId` for an EXISTING
   * thread, or `null` when none exists. Never creates a thread (D-02).
   */
  static getConversationByUser = async (
    userId: string,
  ): Promise<IConversation | null> => {
    const response = await API.GET(`/chat/conversations/by-user/${userId}`);
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch conversation");
    }
    return (response.data as IConversation | null) ?? null;
  };

  static getConversations = async (
    cursor: string | null,
  ): Promise<IConversationsPage> => {
    const response = await API.GET(
      `/chat/conversations?limit=20${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
    );
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch conversations");
    }
    return response.data as IConversationsPage;
  };

  static getMessages = async (
    conversationId: string,
    cursor?: string | null,
  ): Promise<IMessagesPage> => {
    const response = await API.GET(
      `/chat/conversations/${conversationId}/messages?limit=20${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
    );
    if (!response.success) {
      throw new Error(response.message || "Failed to fetch messages");
    }
    return response.data as IMessagesPage;
  };

  /**
   * Send a private message. Text-only sends stay JSON (the durable offline
   * outbox path). When `attachments` are present the request becomes
   * multipart/form-data so the API can upload them through `MediaService`,
   * mirroring `Contest.sendChatMessage`.
   */
  static sendMessage = async (
    conversationId: string,
    body: string,
    clientId?: string,
    attachments?: IChatAttachment[],
  ): Promise<IChatMessage> => {
    const path = `/chat/conversations/${conversationId}/messages`;

    if (attachments && attachments.length > 0) {
      const formData = new FormData();
      if (body) formData.append("body", body);
      if (clientId) formData.append("clientId", clientId);

      attachments.forEach((file) => {
        // @ts-ignore React Native accepts a { uri, type, name } file descriptor.
        formData.append("attachments", {
          uri: file.uri,
          type: file.type || "image/jpeg",
          name: file.name || `chat-${Date.now()}.jpg`,
        });
      });

      const response = await API.PostFormData(path, formData);
      if (!response.success) {
        throw new Error(response.message || "Failed to send message");
      }
      return response.data as IChatMessage;
    }

    const response = await API.POST(path, {
      body,
      ...(clientId ? { clientId } : {}),
    });
    if (!response.success) {
      throw new Error(response.message || "Failed to send message");
    }
    return response.data as IChatMessage;
  };

  static markRead = async (conversationId: string): Promise<void> => {
    await API.PATCH(`/chat/conversations/${conversationId}/read`, {});
  };

  static hideConversation = async (conversationId: string): Promise<void> => {
    await API.DELETE(`/chat/conversations/${conversationId}`);
  };
}
