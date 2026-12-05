import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { isSameDay } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { PaperAirplaneIcon } from "react-native-heroicons/solid";
import { useTheme } from "@/hooks/useThemeContext";
import { useSessionStore } from "@/services/user";
import { usePresence } from "@/hooks/usePresence";
import { useUser } from "@/hooks/api/queries/useUser";
import { useChat } from "@/hooks/useChat";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { IChatAttachment } from "@/services/chat";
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
  const [attachments, setAttachments] = useState<IChatAttachment[]>([]);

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

  /**
   * Pick images for a media message. Same picker options as contest chat, with
   * the 5-file cap enforced client-side to match the API `FilesInterceptor`.
   */
  const pickImages = async () => {
    const remaining = 5 - attachments.length;
    if (remaining <= 0) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.8,
    });
    if (result.canceled) return;

    const picked = result.assets.slice(0, remaining).map((asset) => ({
      uri: asset.uri,
      type: asset.mimeType ?? "image/jpeg",
      name:
        asset.fileName ??
        asset.uri.split("/").pop() ??
        `chat-${Date.now()}.jpg`,
      // Web-only: carry the real DOM File through so the service can append a
      // genuine file part instead of a stringified object (undefined on native).
      file: asset.file,
    }));
    setAttachments((prev) => [...prev, ...picked]);
  };

  const handleSend = async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || isSending) return;
    const files = attachments;
    setInput("");
    setAttachments([]);
    try {
      await send(text, files);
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
          borderTopWidth: 1,
          borderTopColor: isDark ? "#27292B" : "#F7F7F7",
        }}
      >
        {attachments.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 10,
              gap: 10,
            }}
          >
            {attachments.map((item, index) => (
              <View key={`${item.uri}-${index}`} style={{ position: "relative" }}>
                <Image
                  source={{ uri: item.uri }}
                  style={{ width: 56, height: 56, borderRadius: 8 }}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  onPress={() =>
                    setAttachments((prev) =>
                      prev.filter((_, i) => i !== index),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Remove attachment"
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    backgroundColor: isDark ? "#0A0A0A" : "#FFFFFF",
                    borderRadius: 10,
                  }}
                >
                  <Ionicons name="close-circle" size={18} color="#EF4444" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            paddingHorizontal: 12,
            paddingVertical: 12,
            gap: 8,
          }}
        >
          <TouchableOpacity
            onPress={pickImages}
            disabled={isSending}
            accessibilityRole="button"
            accessibilityLabel="Attach media"
            style={{
              width: 36,
              height: 44,
              justifyContent: "center",
              alignItems: "center",
              opacity: isSending ? 0.5 : 1,
            }}
          >
            <Ionicons name="attach-outline" size={24} color="#1D9BF0" />
          </TouchableOpacity>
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
            disabled={(!input.trim() && attachments.length === 0) || isSending}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "#1D9BF0",
              justifyContent: "center",
              alignItems: "center",
              opacity:
                (!input.trim() && attachments.length === 0) || isSending
                  ? 0.5
                  : 1,
            }}
          >
            {isSending ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <PaperAirplaneIcon size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
