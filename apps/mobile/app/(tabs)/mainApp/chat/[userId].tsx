import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ChevronLeftIcon, PaperAirplaneIcon } from "react-native-heroicons/solid";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { useTheme } from "@/hooks/useThemeContext";
import { useSessionStore } from "@/services/user";
import { useChatContext } from "@/components/chat/ChatProvider";
import { Chat, IChatMessage } from "@/services/chat";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { Logger } from "@/services/logger";

interface BubbleMessage extends IChatMessage {
  pending?: boolean;
  failed?: boolean;
}

/**
 * Full-screen transient compose + first-send chat route keyed by `userId`
 * (D-02/D-23). On mount it resolves an EXISTING thread read-only (never
 * creates); `findOrCreateConversation` runs only on the first send.
 */
export default function ChatScreen() {
  const { theme } = useTheme();
  const isDark = theme !== false;
  const currentUser = useSessionStore((state) => state.user);

  const params = useLocalSearchParams<{
    userId: string;
    conversationId?: string;
  }>();
  const userId = params.userId;
  const paramConversationId = params.conversationId;

  const { chatSocket, setActiveConversation } = useChatContext();

  const [conversationId, setConversationId] = useState<string | null>(
    paramConversationId ?? null,
  );
  const [messages, setMessages] = useState<BubbleMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const counterpartyRef = useRef<{ username: string | null; image: string | null }>(
    { username: null, image: null },
  );

  // Resolve an EXISTING thread without creating one (D-02 / review HIGH).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!userId) return;
      setIsLoading(true);
      try {
        if (paramConversationId) {
          const history = await Chat.getMessages(paramConversationId);
          if (!cancelled) {
            setConversationId(paramConversationId);
            setMessages(history.data);
          }
          return;
        }
        const existing = await Chat.getConversationByUser(userId);
        if (cancelled) return;
        if (existing) {
          counterpartyRef.current = {
            username: existing.counterparty?.username ?? null,
            image: existing.counterparty?.image ?? null,
          };
          setConversationId(existing.id);
          const history = await Chat.getMessages(existing.id);
          if (!cancelled) setMessages(history.data);
        }
        // else: transient compose view — no thread, no join.
      } catch (error) {
        Logger.error("Failed to resolve conversation", error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, paramConversationId]);

  // Join the room + receive live messages once we have a conversation id.
  useEffect(() => {
    if (!chatSocket || !conversationId) return;
    setActiveConversation(conversationId);

    const join = () => chatSocket.emit("join", { conversationId });
    if (chatSocket.connected) join();
    chatSocket.on("connect", join);

    const handleMessage = (message: IChatMessage) => {
      if (message.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.some((m) => m.id === message.id)
          ? prev
          : [...prev, message],
      );
      // Reading the thread on-screen clears the unread badge.
      Chat.markRead(conversationId).catch(() => {});
    };
    chatSocket.on("chat:message", handleMessage);

    return () => {
      chatSocket.emit("leave", { conversationId });
      chatSocket.off("connect", join);
      chatSocket.off("chat:message", handleMessage);
      setActiveConversation(null);
    };
  }, [chatSocket, conversationId, setActiveConversation]);

  const handleSend = useCallback(async () => {
    const body = input.trim();
    if (!body || isSending) return;

    const tempId = `temp-${Date.now()}`;
    const optimistic: BubbleMessage = {
      id: tempId,
      conversationId: conversationId ?? "",
      senderId: currentUser?.id ?? "",
      body,
      clientId: null,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");
    setIsSending(true);

    try {
      let activeId = conversationId;
      if (!activeId) {
        const conversation = await Chat.findOrCreateConversation(userId);
        activeId = conversation.id;
        counterpartyRef.current = {
          username: conversation.counterparty?.username ?? null,
          image: conversation.counterparty?.image ?? null,
        };
        setConversationId(activeId);
      }
      const sent = await Chat.sendMessage(activeId, body);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? sent : m)),
      );
    } catch (error) {
      Logger.error("Failed to send message", error);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, pending: false, failed: true } : m,
        ),
      );
    } finally {
      setIsSending(false);
    }
  }, [input, isSending, conversationId, currentUser?.id, userId]);

  const retry = (failed: BubbleMessage) => {
    setMessages((prev) => prev.filter((m) => m.id !== failed.id));
    setInput(failed.body);
  };

  const renderBubble = ({ item }: { item: BubbleMessage }) => {
    const mine = item.senderId === currentUser?.id;
    return (
      <View
        style={{
          alignSelf: mine ? "flex-end" : "flex-start",
          maxWidth: "80%",
          marginVertical: 4,
          opacity: item.pending ? 0.7 : 1,
        }}
      >
        <View
          style={{
            backgroundColor: mine ? "#1D9BF0" : isDark ? "#27292B" : "#F1F1F1",
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text style={{ color: mine ? "#FFFFFF" : isDark ? "#FFFFFF" : "#020B12", fontSize: 14 }}>
            {item.body}
          </Text>
        </View>
        {item.pending ? (
          <Text style={{ fontSize: 10, color: "#8F8F8F", marginTop: 2 }}>
            Sending…
          </Text>
        ) : null}
        {item.failed ? (
          <TouchableOpacity onPress={() => retry(item)}>
            <Text style={{ fontSize: 10, color: "#EF4444", marginTop: 2 }}>
              Not delivered · Tap to retry
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: isDark ? "#0A0A0A" : "#FAFAFA" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: 16,
          paddingHorizontal: 16,
          paddingBottom: 12,
          gap: 8,
        }}
      >
        <TouchableOpacity
          onPress={() => Router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 44, height: 44, justifyContent: "center" }}
        >
          <ChevronLeftIcon size={24} color={isDark ? "#FFFFFF" : "#020B12"} />
        </TouchableOpacity>
        <NetworkImage
          uri={Media.GetProfileImageUris(counterpartyRef.current.image).small}
          loadingUri={require("@/assets/images/profile-img.png")}
          style={{ width: 36, height: 36, borderRadius: 18 }}
        />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 16,
            fontWeight: "600",
            color: isDark ? "#FFFFFF" : "#020B12",
          }}
        >
          {counterpartyRef.current.username
            ? `@${counterpartyRef.current.username}`
            : ""}
        </Text>
      </View>

      {isLoading ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator color="#1D9BF0" />
        </View>
      ) : (
        <FlatList
          data={[...messages].reverse()}
          keyExtractor={(item) => item.id}
          renderItem={renderBubble}
          inverted
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}
        />
      )}

      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          paddingHorizontal: 16,
          paddingVertical: 12,
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: isDark ? "#27292B" : "#F7F7F7",
        }}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Type a message…"
          placeholderTextColor="#8F8F8F"
          multiline
          style={{
            flex: 1,
            maxHeight: 100,
            minHeight: 44,
            borderRadius: 22,
            paddingHorizontal: 16,
            paddingVertical: 10,
            fontSize: 14,
            color: isDark ? "#FFFFFF" : "#020B12",
            backgroundColor: isDark ? "#1D1F20" : "#FFFFFF",
            borderWidth: 1,
            borderColor: isDark ? "#27292B" : "#E7F4FD",
          }}
        />
        <TouchableOpacity
          onPress={handleSend}
          disabled={!input.trim() || isSending}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "#1D9BF0",
            justifyContent: "center",
            alignItems: "center",
            opacity: !input.trim() || isSending ? 0.5 : 1,
          }}
        >
          <PaperAirplaneIcon size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
