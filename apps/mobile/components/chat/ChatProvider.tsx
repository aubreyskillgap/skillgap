import React, {
  createContext,
  useContext,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient, InfiniteData } from "@tanstack/react-query";
import { Socket } from "socket.io-client";
import { useSocket } from "@/hooks/useSocket";
import { useTheme } from "@/hooks/useThemeContext";
import { useSessionStore } from "@/services/user";
import { SessionStore } from "@/services/sessionStore";
import { Router } from "@/services/router";
import { queryKeys } from "@/hooks/api/keys";
import { useConversations } from "@/hooks/api/queries/useConversations";
import { IChatMessage, IConversationsPage, chatRoute } from "@/services/chat";
import ArrivalBanner, { ArrivalState } from "@/components/chat/ArrivalBanner";

interface ChatContextType {
  chatSocket: Socket | null;
  isConnected: boolean;
  /** Recipient-only unread total (D-18) — never the counterparty's read state. */
  unreadCount: number;
  /** The conversation currently on screen (suppresses unread bumps). */
  setActiveConversation: (conversationId: string | null) => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

/**
 * Dev-only singleton guard: exactly one `/chat` socket per client (Pitfall 7).
 * A second mount during the same session is a wiring bug that would double the
 * arrival banner / unread count, so fail loudly in development.
 */
let chatProviderMounted = false;

/**
 * Owns the app's single `/chat` Socket.IO connection above all routes and
 * aggregates the recipient-only unread badge from the conversation list.
 */
export const ChatProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const { theme } = useTheme();
  const isDark = theme !== false;
  const user = useSessionStore((state) => state.user);
  const token = SessionStore.accessToken();
  const { socket: chatSocket, isConnected } = useSocket("chat", token);
  const activeConversationRef = useRef<string | null>(null);
  const [arrival, setArrival] = useState<ArrivalState | null>(null);

  const { conversations } = useConversations();

  const unreadCount = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations],
  );

  useEffect(() => {
    if (chatProviderMounted) {
      if (__DEV__) {
        throw new Error(
          "ChatProvider must be mounted exactly once (single /chat socket).",
        );
      }
      return;
    }
    chatProviderMounted = true;
    return () => {
      chatProviderMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!chatSocket || !user) return;

    const handleMessage = (message: IChatMessage) => {
      const isMine = message.senderId === user.id;
      const isActive =
        activeConversationRef.current === message.conversationId;

      // App-level arrival banner: only for a message from someone else while
      // NOT viewing that conversation (D-13/D-24).
      if (!isMine && !isActive) {
        setArrival((prev) => ({
          count: (prev?.count ?? 0) + 1,
          username: message.sender?.username ?? prev?.username ?? null,
          preview:
            message.body.trim() ||
            (message.attachments?.length ? "Sent an attachment" : ""),
          conversationId: message.conversationId,
          userId: message.senderId,
        }));
      }

      queryClient.setQueryData<InfiniteData<IConversationsPage>>(
        queryKeys.chats.list(),
        (old) => {
          if (!old) {
            queryClient.invalidateQueries({ queryKey: queryKeys.chats.list() });
            return old;
          }

          let found = false;

          const pages = old.pages.map((page) => {
            const data = page.data.map((conversation) => {
              if (conversation.id !== message.conversationId) {
                return conversation;
              }
              found = true;
              return {
                ...conversation,
                lastMessageSnippet:
                  message.body.trim() ||
                  (message.attachments?.length ? "Attachment" : ""),
                lastMessageAt: message.createdAt,
                unreadCount:
                  isMine || isActive
                    ? conversation.unreadCount
                    : conversation.unreadCount + 1,
              };
            });
            return { ...page, data };
          });

          // A brand-new thread is not in the cache yet; refetch so it appears
          // in the correct (most-recent-first) position with server unread.
          if (!found) {
            queryClient.invalidateQueries({ queryKey: queryKeys.chats.list() });
            return old;
          }
          return { ...old, pages };
        },
      );
    };

    chatSocket.on("chat:message", handleMessage);
    return () => {
      chatSocket.off("chat:message", handleMessage);
    };
  }, [chatSocket, user, queryClient]);

  // Auto-dismiss the arrival banner ~4s after the latest arrival (D-24).
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(() => setArrival(null), 4000);
    return () => clearTimeout(timer);
  }, [arrival]);

  const setActiveConversation = useCallback(
    (conversationId: string | null) => {
      activeConversationRef.current = conversationId;
      if (conversationId) {
        queryClient.setQueryData<InfiniteData<IConversationsPage>>(
          queryKeys.chats.list(),
          (old) => {
            if (!old) return old;
            const pages = old.pages.map((page) => ({
              ...page,
              data: page.data.map((c) =>
                c.id === conversationId ? { ...c, unreadCount: 0 } : c,
              ),
            }));
            return { ...old, pages };
          },
        );
      }
    },
    [queryClient],
  );

  const value = useMemo(
    () => ({ chatSocket, isConnected, unreadCount, setActiveConversation }),
    [chatSocket, isConnected, unreadCount, setActiveConversation],
  );

  return (
    <ChatContext.Provider value={value}>
      {children}
      {arrival ? (
        <ArrivalBanner
          arrival={arrival}
          isDark={isDark}
          onPress={() => {
            setArrival(null);
            Router.push(chatRoute(arrival.userId));
          }}
        />
      ) : null}
    </ChatContext.Provider>
  );
};

export const useChatContext = () => {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error("useChatContext must be used within a ChatProvider");
  }
  return context;
};
