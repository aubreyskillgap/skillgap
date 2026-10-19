import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { isSameDay } from "date-fns";
import { PaperAirplaneIcon } from "react-native-heroicons/solid";
import { useTheme } from "@/hooks/useThemeContext";
import { useSessionStore } from "@/services/user";
import { usePresence } from "@/hooks/usePresence";
import { useUser } from "@/hooks/api/queries/useUser";
import { useChat } from "@/hooks/useChat";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import MessageBubble, { BubbleMessage } from "@/components/chat/MessageBubble";
import DaySeparator from "@/components/chat/DaySeparator";
import ChatHeader from "@/components/chat/ChatHeader";

type RenderItem =
  | {
      kind: "message";
      message: BubbleMessage;
      isMe: boolean;
      showAvatar: boolean;
    }
  | { kind: "separator"; date: Date; key: string };

/**
 * Full-screen chat (CHAT-04/CHAT-05, D-06/D-23/D-25): history with day
 * separators and grouped avatars, keyset paging on scroll, live messages,
 * optimistic send with pending/failed/retry, and a composer.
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
  const providedConversationId = params.conversationId;

  const {
    counterparty,
    messages,
    send,
    retry,
    discard,
    isLoading,
    isError,
    isSending,
    isOffline,
    pendingCount,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useChat({ userId, conversationId: providedConversationId });

  const presence = usePresence(userId ? [userId] : []);
  const isOnline = userId ? !!presence[userId] : false;

  // The header must identify the peer even before a thread exists (opened from
  // a profile CTA / push deep-link). `useChat().counterparty` is only populated
  // for an existing conversation, so fall back to the profile query keyed by
  // the route's userId, which always tells us the @username and avatar.
  const { data: peer } = useUser(userId || undefined);

  const [input, setInput] = useState("");

  const { onEndReached, onMomentumScrollBegin } = useInfiniteScroll(
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  );

  const items = useMemo(() => {
    const out: RenderItem[] = [];
    messages.forEach((message, index) => {
      const newer = messages[index - 1];
      const showAvatar =
        !newer ||
        newer.senderId !== message.senderId ||
        !isSameDay(new Date(newer.createdAt), new Date(message.createdAt));
      out.push({
        kind: "message",
        message,
        isMe: message.senderId === currentUser?.id,
        showAvatar,
      });

      const older = messages[index + 1];
      const date = new Date(message.createdAt);
      if (!older || !isSameDay(date, new Date(older.createdAt))) {
        out.push({ kind: "separator", date, key: `sep-${message.id}` });
      }
    });
    return out;
  }, [messages, currentUser?.id]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isSending) return;
    setInput("");
    try {
      await send(text);
    } catch {
      // The optimistic bubble renders the failed state + retry.
    }
  };

  const renderItem = ({ item }: { item: RenderItem }) => {
    if (item.kind === "separator") return <DaySeparator date={item.date} />;
    return (
      <MessageBubble
        message={item.message}
        isMe={item.isMe}
        showAvatar={item.showAvatar}
        isDark={isDark}
        onRetry={retry}
        onDiscard={discard}
      />
    );
  };

  const renderFooter = () =>
    isFetchingNextPage ? (
      <View style={{ paddingVertical: 12 }}>
        <ActivityIndicator color="#1D9BF0" />
      </View>
    ) : null;

  return (
    // Android runs edge-to-edge (SDK 54), so the OS no longer resizes the
    // window for the IME (adjustResize is inert). `behavior` must therefore be
    // set on Android too — `undefined` makes KeyboardAvoidingView a no-op and
    // leaves the composer underneath the keyboard. "padding" lifts the
    // composer by (frame bottom - keyboard top) using keyboardDidShow's
    // screenY, which is the same calculation iOS needs.
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: isDark ? "#0A0A0A" : "#FAFAFA" }}
      behavior="padding"
    >
      <ChatHeader
        userId={userId}
        username={counterparty?.username ?? peer?.username ?? null}
        image={counterparty?.image ?? peer?.image ?? null}
        isOnline={isOnline}
        isDark={isDark}
      />

      {isLoading && messages.length === 0 ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator color="#1D9BF0" />
        </View>
      ) : isError && messages.length === 0 ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <Text style={{ fontSize: 14, color: "#8F8F8F", marginBottom: 16 }}>
            Couldn&apos;t load messages.
          </Text>
          <TouchableOpacity
            onPress={() => refetch()}
            accessibilityRole="button"
            style={{
              borderWidth: 1,
              borderColor: "#1D9BF0",
              borderRadius: 12,
              paddingVertical: 8,
              paddingHorizontal: 20,
            }}
          >
            <Text style={{ color: "#1D9BF0", fontSize: 14, fontWeight: "600" }}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) =>
            item.kind === "separator" ? item.key : item.message.id
          }
          renderItem={renderItem}
          inverted
          onEndReached={onEndReached}
          onMomentumScrollBegin={onMomentumScrollBegin}
          onEndReachedThreshold={0.5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}
          ListFooterComponent={renderFooter}
        />
      )}

      {isOffline && pendingCount > 0 ? (
        <View
          style={{
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: isDark ? "#1D1F20" : "#FFF7E6",
          }}
        >
          <Text style={{ fontSize: 12, color: isDark ? "#FFDA44" : "#8A6A00" }}>
            {"You're offline. Messages will send when you're back online."}
          </Text>
        </View>
      ) : null}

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
