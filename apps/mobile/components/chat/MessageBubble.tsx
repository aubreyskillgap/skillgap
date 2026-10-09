import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { format } from "date-fns";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IChatMessage } from "@/services/chat";

export interface BubbleMessage extends IChatMessage {
  pending?: boolean;
  failed?: boolean;
  failedNonRetryable?: boolean;
}

/**
 * UI-SPEC message bubble (D-25): own right/accent `#1D9BF0` + `#FFFFFF`, other
 * left/secondary, radius 16 with a flat tail, max width 85%, HH:mm time, and a
 * TEXT status caption (pending/sent/failed) — never color alone.
 */
const MessageBubble = ({
  message,
  isMe,
  showAvatar,
  isDark,
  onRetry,
  onDiscard,
}: {
  message: BubbleMessage;
  isMe: boolean;
  showAvatar: boolean;
  isDark: boolean;
  onRetry?: (message: BubbleMessage) => void;
  onDiscard?: (message: BubbleMessage) => void;
}) => {
  const time = format(new Date(message.createdAt), "HH:mm");
  const avatarSource = message.sender?.image ?? null;

  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: isMe ? "flex-end" : "flex-start",
        alignItems: "flex-end",
        marginVertical: 2,
      }}
    >
      {!isMe ? (
        showAvatar ? (
          <NetworkImage
            uri={Media.GetProfileImageUris(avatarSource).small}
            loadingUri={require("@/assets/images/profile-img.png")}
            style={{ width: 28, height: 28, borderRadius: 14, marginRight: 8 }}
          />
        ) : (
          <View style={{ width: 36 }} />
        )
      ) : null}

      <View style={{ maxWidth: "85%" }}>
        <View
          style={{
            backgroundColor: isMe
              ? "#1D9BF0"
              : isDark
                ? "#27292B"
                : "#F1F1F1",
            borderRadius: 16,
            borderBottomRightRadius: isMe ? 4 : 16,
            borderBottomLeftRadius: isMe ? 16 : 4,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text
            style={{
              fontSize: 14,
              color: isMe ? "#FFFFFF" : isDark ? "#FFFFFF" : "#020B12",
            }}
          >
            {message.body}
          </Text>
          <Text
            style={{
              fontSize: 10,
              marginTop: 2,
              alignSelf: "flex-end",
              color: isMe ? "rgba(255,255,255,0.8)" : "#8F8F8F",
            }}
          >
            {time}
          </Text>
        </View>

        {isMe && message.pending ? (
          <Text style={{ fontSize: 10, color: "#8F8F8F", marginTop: 2 }}>
            Sending…
          </Text>
        ) : null}
        {isMe && message.failed ? (
          message.failedNonRetryable ? (
            <TouchableOpacity onPress={() => onDiscard?.(message)}>
              <Text style={{ fontSize: 10, color: "#EF4444", marginTop: 2 }}>
                Not delivered · Remove
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => onRetry?.(message)}>
              <Text style={{ fontSize: 10, color: "#EF4444", marginTop: 2 }}>
                Not delivered · Tap to retry
              </Text>
            </TouchableOpacity>
          )
        ) : null}
      </View>
    </View>
  );
};

export default MessageBubble;
