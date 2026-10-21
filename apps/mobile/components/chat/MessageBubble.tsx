import React, { useState } from "react";
import {
  Image,
  Linking,
  Modal,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { format } from "date-fns";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IChatMessage } from "@/services/chat";

/**
 * Cloudinary serves images under `/image/upload/`; local picker URIs carry an
 * image extension. Anything else (video/document) is shown as a link chip
 * instead of a broken thumbnail.
 */
const isImageUri = (uri: string) =>
  /\/(jpe?g|png|gif|webp|heic|heif|bmp)(\?.*)?$/i.test(uri) ||
  uri.includes("/image/upload/");

export interface BubbleMessage extends IChatMessage {
  /** Local file URIs for a media message that is still uploading. */
  localAttachments?: string[];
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
  const [preview, setPreview] = useState<string | null>(null);

  // Uploaded URLs once the server confirms; local URIs while the upload is in
  // flight. Both render identically.
  const attachments = message.attachments?.length
    ? message.attachments
    : (message.localAttachments ?? []);
  const hasBody = !!message.body.trim();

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
          {attachments.length > 0 ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 4,
                marginBottom: hasBody ? 6 : 0,
              }}
            >
              {attachments.map((uri) =>
                isImageUri(uri) ? (
                  <TouchableOpacity
                    key={uri}
                    onPress={() => setPreview(uri)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel="View attachment"
                  >
                    <Image
                      source={{ uri }}
                      style={{ width: 140, height: 110, borderRadius: 10 }}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    key={uri}
                    onPress={() => Linking.openURL(uri)}
                    accessibilityRole="link"
                    accessibilityLabel="Open attachment"
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 10,
                      maxWidth: 180,
                      backgroundColor: isMe
                        ? "rgba(255,255,255,0.2)"
                        : isDark
                          ? "#3A3D40"
                          : "#E4E4E4",
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12,
                        color: isMe ? "#FFFFFF" : isDark ? "#FFFFFF" : "#020B12",
                      }}
                    >
                      Attachment
                    </Text>
                  </TouchableOpacity>
                ),
              )}
            </View>
          ) : null}
          {hasBody ? (
            <Text
              style={{
                fontSize: 14,
                color: isMe ? "#FFFFFF" : isDark ? "#FFFFFF" : "#020B12",
              }}
            >
              {message.body}
            </Text>
          ) : null}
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

      <Modal
        visible={!!preview}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.92)",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <TouchableOpacity
            onPress={() => setPreview(null)}
            accessibilityRole="button"
            accessibilityLabel="Close attachment preview"
            style={{ position: "absolute", top: 50, right: 20, zIndex: 10 }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "600" }}>
              Close
            </Text>
          </TouchableOpacity>
          {preview ? (
            <Image
              source={{ uri: preview }}
              style={{ width: "100%", height: "80%" }}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

export default MessageBubble;
