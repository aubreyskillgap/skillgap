import { Platform } from "react-native";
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
 * used by contest chat (`services/contest.ts#sendChatMessage`), plus the real
 * DOM `File` that `expo-image-picker` exposes on web (`ImagePickerAsset.file`).
 */
export interface IChatAttachment {
  uri: string;
  type?: string;
  name?: string;
  /**
   * Web-only. Browser `FormData` cannot serialise the native
   * `{ uri, type, name }` descriptor — it stringifies the object into a text
   * field (`[object Object]`) — so on web we must append this File/Blob
   * instead, with a filename, for Multer to treat it as a file part.
   */
  file?: Blob;
}

const DEFAULT_ATTACHMENT_TYPE = "image/jpeg";

/**
 * Append one attachment to a multipart `FormData` in the shape the current
 * runtime understands:
 *
 * - Web: append a real `File`/`Blob` with a filename so the browser emits a
 *   file part. If the picker did not provide `file` (e.g. an older picker or a
 *   non-image source), fetch the `blob:` URI, which the browser can always do.
 * - Native (iOS/Android): React Native's `FormData` understands the
 *   `{ uri, type, name }` descriptor and streams the file from disk.
 */
async function appendAttachment(
  formData: FormData,
  field: string,
  attachment: IChatAttachment,
  index: number,
): Promise<void> {
  const name =
    attachment.name ||
    attachment.uri.split("/").pop() ||
    `chat-${Date.now()}-${index}.jpg`;
  const type = attachment.type || DEFAULT_ATTACHMENT_TYPE;

  if (attachment.file) {
    formData.append(field, attachment.file, name);
    return;
  }

  if (Platform.OS === "web") {
    const response = await fetch(attachment.uri);
    formData.append(field, await response.blob(), name);
    return;
  }

  // React Native accepts a { uri, type, name } file descriptor.
  formData.append(field, { uri: attachment.uri, type, name } as any);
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

      for (let index = 0; index < attachments.length; index += 1) {
        await appendAttachment(
          formData,
          "attachments",
          attachments[index],
          index,
        );
      }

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
