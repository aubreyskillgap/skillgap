import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { chatRoute, IConversation } from "@/services/chat";

const relativeTime = (iso: string | null): string => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
};

/**
 * One Chats-list row: avatar + presence dot + @username + one-line snippet +
 * relative timestamp + recipient-only unread badge (D-18/D-19). Tapping routes
 * to the chat screen, passing `conversationId` as an optional hint so history
 * loads immediately (the screen still resolves by participant when absent).
 */
const ConversationRow = ({
  conversation,
  isDark,
}: {
  conversation: IConversation;
  isDark: boolean;
}) => {
  const rowBg = isDark ? "#1D1F20" : "#FFFFFF";
  const counterparty = conversation.counterparty;
  const unread = conversation.unreadCount > 0;
  const counterpartyId = counterparty?.id;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityRole="button"
      disabled={!counterpartyId}
      onPress={() =>
        counterpartyId &&
        Router.push({
          pathname: chatRoute(counterpartyId),
          params: { conversationId: conversation.id },
        })
      }
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 12,
        paddingHorizontal: 4,
        minHeight: 44,
        borderBottomWidth: 1,
        borderBottomColor: isDark ? "#27292B" : "#F7F7F7",
      }}
    >
      <View style={{ position: "relative", width: 44, height: 44 }}>
        <NetworkImage
          uri={Media.GetProfileImageUris(counterparty?.image ?? null).small}
          loadingUri={require("@/assets/images/profile-img.png")}
          style={{ width: 44, height: 44, borderRadius: 22 }}
        />
        <View
          accessibilityLabel={counterparty?.isOnline ? "Online" : "Offline"}
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: counterparty?.isOnline ? "#22C55E" : "#94A3B8",
            borderWidth: 2,
            borderColor: rowBg,
          }}
        />
      </View>

      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: isDark ? "#FFFFFF" : "#020B12",
          }}
        >
          @{counterparty?.username ?? "unknown"}
        </Text>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{
            fontSize: 12,
            fontWeight: "400",
            color: "#8F8F8F",
            marginTop: 2,
          }}
        >
          {conversation.lastMessageSnippet ?? ""}
        </Text>
      </View>

      <View style={{ alignItems: "flex-end", marginLeft: 8, gap: 6 }}>
        <Text style={{ fontSize: 12, fontWeight: "400", color: "#8F8F8F" }}>
          {relativeTime(conversation.lastMessageAt)}
        </Text>
        {unread ? (
          <View
            accessibilityRole="text"
            accessibilityLabel={`${conversation.unreadCount} unread messages`}
            style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 6,
              backgroundColor: "#1D9BF0",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>
              {conversation.unreadCount > 9 ? "9+" : conversation.unreadCount}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

export default ConversationRow;
