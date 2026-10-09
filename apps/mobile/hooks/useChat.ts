import { useCallback, useEffect, useMemo, useState } from "react";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import { useAuthenticatedInfiniteQuery } from "./api/useAuthenticatedQuery";
import { queryKeys } from "./api/keys";
import {
  Chat,
  IChatCounterparty,
  IChatMessage,
  IMessagesPage,
} from "@/services/chat";
import { useChatContext } from "@/components/chat/ChatProvider";
import { useSessionStore } from "@/services/user";
import { BubbleMessage } from "@/components/chat/MessageBubble";

/**
 * Per-conversation history + send + reconnect + dedupe (CHAT-04, D-06/D-10/D-11).
 *
 * Consumes the ChatProvider socket (never opens a second `/chat` connection).
 * When given only a `userId` (route keyed by userId / push deep-link), it
 * resolves the existing thread via the read-only peer lookup and enables the
 * history query only when a thread exists — `findOrCreateConversation` runs only
 * on the first send (D-02, review HIGH).
 */
export const useChat = ({
  userId,
  conversationId: providedConversationId,
}: {
  userId?: string;
  conversationId?: string;
}) => {
  const queryClient = useQueryClient();
  const user = useSessionStore((s) => s.user);
  const { chatSocket, setActiveConversation } = useChatContext();

  const [conversationId, setConversationId] = useState<string | null>(
    providedConversationId ?? null,
  );
  const [counterparty, setCounterparty] = useState<IChatCounterparty | null>(
    null,
  );
  const [isResolving, setIsResolving] = useState(!providedConversationId);
  const [optimistic, setOptimistic] = useState<BubbleMessage[]>([]);

  // Resolve the thread read-only (never creates one).
  useEffect(() => {
    if (!userId) {
      setIsResolving(false);
      return;
    }
    let cancelled = false;
    setIsResolving(!providedConversationId);
    Chat.getConversationByUser(userId)
      .then((existing) => {
        if (cancelled) return;
        if (existing) {
          setCounterparty(existing.counterparty ?? null);
          if (!providedConversationId) setConversationId(existing.id);
        } else if (!providedConversationId) {
          setConversationId(null);
        }
      })
      .catch(() => {
        /* transient compose view on lookup failure */
      })
      .finally(() => {
        if (!cancelled) setIsResolving(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, providedConversationId]);

  const historyQuery = useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.chats.messages(conversationId ?? "none"),
    queryFn: ({ pageParam }) =>
      Chat.getMessages(conversationId as string, pageParam as string | null),
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage && lastPage.meta.nextCursor
        ? lastPage.meta.nextCursor
        : undefined,
    initialPageParam: null as string | null,
    enabled: !!conversationId,
    staleTime: 1000 * 30,
  });

  // Join + reconnect re-join + live messages (deduped by id).
  useEffect(() => {
    if (!chatSocket || !conversationId) return;
    setActiveConversation(conversationId);

    const onConnect = () => {
      chatSocket.emit("join", { conversationId });
      queryClient.invalidateQueries({
        queryKey: queryKeys.chats.messages(conversationId),
      });
    };
    if (chatSocket.connected) onConnect();
    chatSocket.on("connect", onConnect);

    const onMessage = (message: IChatMessage) => {
      if (message.conversationId !== conversationId) return;
      // Reconcile a temp bubble by clientId.
      setOptimistic((prev) =>
        prev.filter((m) => !(m.clientId && m.clientId === message.clientId)),
      );
      queryClient.setQueryData<InfiniteData<IMessagesPage>>(
        queryKeys.chats.messages(conversationId),
        (old) => {
          if (!old) return old;
          const exists = old.pages.some((p) =>
            p.data.some((m) => m.id === message.id),
          );
          if (exists) return old;
          const pages = [...old.pages];
          pages[0] = {
            ...pages[0],
            data: [message, ...(pages[0]?.data ?? [])],
          };
          return { ...old, pages };
        },
      );
      Chat.markRead(conversationId).catch(() => {});
    };
    chatSocket.on("chat:message", onMessage);

    return () => {
      chatSocket.off("connect", onConnect);
      chatSocket.off("chat:message", onMessage);
      setActiveConversation(null);
    };
  }, [chatSocket, conversationId, queryClient, setActiveConversation]);

  const history = useMemo(
    () => historyQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [historyQuery.data],
  );

  const messages = useMemo(() => {
    const serverIds = new Set(history.map((m) => m.id));
    const temps = optimistic.filter((m) => !serverIds.has(m.id));
    return [...temps, ...history];
  }, [history, optimistic]);

  const send = useCallback(
    async (body: string) => {
      const text = body.trim();
      if (!text) return;
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const temp: BubbleMessage = {
        id: tempId,
        conversationId: conversationId ?? "",
        senderId: user?.id ?? "",
        body: text,
        clientId: tempId,
        createdAt: new Date().toISOString(),
        sender: {
          id: user?.id ?? "",
          username: user?.username ?? null,
          image: user?.image ?? null,
        },
        pending: true,
      };
      setOptimistic((prev) => [...prev, temp]);

      try {
        let activeId = conversationId;
        if (!activeId) {
          if (!userId) throw new Error("Missing recipient");
          const conversation = await Chat.findOrCreateConversation(userId);
          activeId = conversation.id;
          setConversationId(activeId);
          setCounterparty(conversation.counterparty ?? null);
        }
        const sent = await Chat.sendMessage(activeId, text, tempId);
        setOptimistic((prev) => prev.filter((m) => m.id !== tempId));
        queryClient.setQueryData<InfiniteData<IMessagesPage>>(
          queryKeys.chats.messages(activeId),
          (old) => {
            if (!old) return old;
            const exists = old.pages.some((p) =>
              p.data.some((m) => m.id === sent.id),
            );
            if (exists) return old;
            const pages = [...old.pages];
            pages[0] = {
              ...pages[0],
              data: [sent, ...(pages[0]?.data ?? [])],
            };
            return { ...old, pages };
          },
        );
      } catch (error) {
        setOptimistic((prev) =>
          prev.map((m) =>
            m.id === tempId ? { ...m, pending: false, failed: true } : m,
          ),
        );
        throw error;
      }
    },
    [conversationId, user, userId, queryClient],
  );

  const retry = useCallback(
    (message: BubbleMessage) => {
      setOptimistic((prev) => prev.filter((m) => m.id !== message.id));
      void send(message.body);
    },
    [send],
  );

  return {
    conversationId,
    counterparty,
    messages,
    send,
    retry,
    isLoading: historyQuery.isLoading || isResolving,
    isError: historyQuery.isError,
    refetch: historyQuery.refetch,
    hasNextPage: historyQuery.hasNextPage,
    isFetchingNextPage: historyQuery.isFetchingNextPage,
    fetchNextPage: historyQuery.fetchNextPage,
  };
};
