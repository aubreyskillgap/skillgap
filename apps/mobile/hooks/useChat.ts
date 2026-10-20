import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import { useNetInfo } from "@react-native-community/netinfo";
import { useAuthenticatedInfiniteQuery } from "./api/useAuthenticatedQuery";
import { queryKeys } from "./api/keys";
import {
  Chat,
  IChatCounterparty,
  IChatMessage,
  IMessagesPage,
} from "@/services/chat";
import { ChatOutbox, OutboxItem } from "@/services/chatOutbox";
import { ToastBox } from "@/services/toast";
import { useChatContext } from "@/components/chat/ChatProvider";
import { useSessionStore } from "@/services/user";
import { BubbleMessage } from "@/components/chat/MessageBubble";

/**
 * Per-conversation history + send + reconnect + dedupe + durable offline outbox
 * (CHAT-04/CHAT-05, D-06/D-10/D-11/D-22/D-23).
 *
 * Consumes the ChatProvider socket (never opens a second `/chat` connection).
 * When given only a `userId` (route keyed by userId / push deep-link), it
 * resolves the existing thread via the read-only peer lookup and enables the
 * history query only when a thread exists — `findOrCreateConversation` runs only
 * at flush time for a first message (D-02, review HIGH).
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
  const netInfo = useNetInfo();

  const [conversationId, setConversationId] = useState<string | null>(
    providedConversationId ?? null,
  );
  const [counterparty, setCounterparty] = useState<IChatCounterparty | null>(
    null,
  );
  const [isResolving, setIsResolving] = useState(!providedConversationId);
  const [outboxItems, setOutboxItems] = useState<OutboxItem[]>([]);
  const [isFlushing, setIsFlushing] = useState(false);
  const flushingRef = useRef(false);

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

  const refreshOutbox = useCallback(async () => {
    setOutboxItems(await ChatOutbox.list());
  }, []);

  const flushOutbox = useCallback(async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    setIsFlushing(true);
    try {
      await ChatOutbox.flush({
        onSent: (item, message) => {
          const cid = item.conversationId ?? (message as IChatMessage).conversationId;
          if (cid) setConversationId((prev) => prev ?? cid);
          queryClient.setQueryData<InfiniteData<IMessagesPage>>(
            queryKeys.chats.messages(cid),
            (old) => {
              if (!old) return old;
              const sent = message as IChatMessage;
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
        },
        onRateLimited: () =>
          ToastBox(
            "warning",
            "You're sending messages too quickly. Please wait a moment.",
            "Slow down",
          ),
      });
    } finally {
      flushingRef.current = false;
      setIsFlushing(false);
      await refreshOutbox();
    }
  }, [queryClient, refreshOutbox]);

  // Load the persisted queue on mount, then attempt a flush.
  useEffect(() => {
    void (async () => {
      await refreshOutbox();
      void flushOutbox();
    })();
  }, [refreshOutbox, flushOutbox]);

  // Flush when connectivity returns.
  const wasOffline = useRef(false);
  useEffect(() => {
    if (netInfo.isConnected === false) {
      wasOffline.current = true;
    } else if (netInfo.isConnected === true && wasOffline.current) {
      wasOffline.current = false;
      void flushOutbox();
    }
  }, [netInfo.isConnected, flushOutbox]);

  // Join + reconnect re-join + live messages (deduped by id) + flush on connect.
  useEffect(() => {
    if (!chatSocket || !conversationId) return;
    setActiveConversation(conversationId);

    const onConnect = () => {
      chatSocket.emit("join", { conversationId });
      queryClient.invalidateQueries({
        queryKey: queryKeys.chats.messages(conversationId),
      });
      void flushOutbox();
    };
    if (chatSocket.connected) onConnect();
    chatSocket.on("connect", onConnect);

    const onMessage = (message: IChatMessage) => {
      if (message.conversationId !== conversationId) return;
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
  }, [chatSocket, conversationId, queryClient, setActiveConversation, flushOutbox]);

  const history = useMemo(
    () => historyQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [historyQuery.data],
  );

  // Outbox items relevant to this thread, mapped to pending/failed bubbles.
  const outboxBubbles = useMemo<BubbleMessage[]>(() => {
    const relevant = outboxItems.filter(
      (i) =>
        (conversationId && i.conversationId === conversationId) ||
        (userId && i.recipientId === userId),
    );
    return relevant.map((i) => ({
      id: i.tempId,
      conversationId: i.conversationId ?? conversationId ?? "",
      senderId: user?.id ?? "",
      body: i.body,
      clientId: i.tempId,
      createdAt: new Date(i.createdAt).toISOString(),
      sender: {
        id: user?.id ?? "",
        username: user?.username ?? null,
        image: user?.image ?? null,
      },
      pending: !i.failed,
      failed: !!i.failed,
      failedNonRetryable: !!i.failedNonRetryable,
    }));
  }, [outboxItems, conversationId, userId, user]);

  const messages = useMemo(() => {
    // Reconcile optimistic outbox bubbles against server history by BOTH keys.
    // A temp bubble is keyed by `tempId`, while the server stores the same id as
    // `clientId` (exactly-once send) and returns a different row `id`. Filtering
    // on `id` alone leaves the temp bubble and the server copy on screen at the
    // same time until the outbox state is refreshed — the visible duplicate.
    const serverIds = new Set(history.map((m) => m.id));
    const acknowledgedClientIds = new Set(
      history
        .map((m) => m.clientId)
        .filter((clientId): clientId is string => !!clientId),
    );
    const temps = outboxBubbles.filter(
      (m) =>
        !serverIds.has(m.id) &&
        (!m.clientId || !acknowledgedClientIds.has(m.clientId)),
    );
    return [...temps, ...history];
  }, [history, outboxBubbles]);

  const send = useCallback(
    async (body: string) => {
      const text = body.trim();
      if (!text || !userId) return;
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await ChatOutbox.enqueue({
        tempId,
        recipientId: userId,
        conversationId: conversationId ?? undefined,
        body: text,
        createdAt: Date.now(),
      });
      await refreshOutbox();
      await flushOutbox();
    },
    [conversationId, userId, refreshOutbox, flushOutbox],
  );

  const retry = useCallback(() => {
    void flushOutbox();
  }, [flushOutbox]);

  const discard = useCallback(
    async (message: BubbleMessage) => {
      await ChatOutbox.remove(message.id);
      await refreshOutbox();
    },
    [refreshOutbox],
  );

  const pendingCount = outboxBubbles.length;

  return {
    conversationId,
    counterparty,
    messages,
    send,
    retry,
    discard,
    isLoading: historyQuery.isLoading || isResolving,
    isError: historyQuery.isError,
    isSending: isFlushing,
    isOffline: netInfo.isConnected === false,
    pendingCount,
    refetch: historyQuery.refetch,
    hasNextPage: historyQuery.hasNextPage,
    isFetchingNextPage: historyQuery.isFetchingNextPage,
    fetchNextPage: historyQuery.fetchNextPage,
  };
};
