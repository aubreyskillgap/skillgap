import React, { useState } from "react";
import {
  FlatList,
  Image,
  Linking,
  Modal,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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

/**
 * Attachment grid metrics.
 *
 * `flexWrap` only breaks lines when the wrapping container has a *definite*
 * width. Inside a message bubble the wrapper is auto-width (`maxWidth: "85%"`),
 * so the wrap container used to measure with an undefined width and Yoga put
 * every 140px tile on its own line. We therefore derive the content width from
 * the window and give the container that exact width.
 */
const CHAT_HORIZONTAL_GUTTER = 32; // FlatList contentContainer paddingHorizontal 16 * 2
const AVATAR_COLUMN = 36; // 28px avatar + 8px margin, or its 36px spacer
const BUBBLE_HORIZONTAL_PADDING = 24; // paddingHorizontal 12 * 2
const GRID_GAP = 4;
/** Keep bubbles readable on tablets/web, where 85% of the window is huge. */
const MAX_GRID_WIDTH = 320;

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
  // Index of the open image in `imageAttachments` (null = gallery closed), plus
  // the page currently on screen (kept for the "n / m" counter).
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewPage, setPreviewPage] = useState(0);

  // Uploaded URLs once the server confirms; local URIs while the upload is in
  // flight. Both render identically.
  const attachments = message.attachments?.length
    ? message.attachments
    : (message.localAttachments ?? []);
  const hasBody = !!message.body.trim();

  const { width: windowWidth } = useWindowDimensions();
  const imageAttachments = attachments.filter(isImageUri);
  const imageCount = imageAttachments.length;
  const isMultiImage = imageCount > 1;

  // Width available to this bubble: the message row minus the list gutter and,
  // for incoming messages, the avatar column. The bubble is capped at 85% of
  // that, so the grid can never overflow.
  const availableRowWidth =
    windowWidth - CHAT_HORIZONTAL_GUTTER - (isMe ? 0 : AVATAR_COLUMN);
  const gridWidth = Math.max(
    0,
    Math.min(
      availableRowWidth * 0.85 - BUBBLE_HORIZONTAL_PADDING,
      MAX_GRID_WIDTH,
    ),
  );
  const tileWidth = isMultiImage
    ? Math.floor((gridWidth - GRID_GAP) / 2)
    : gridWidth;
  const tileHeight = isMultiImage ? tileWidth : Math.round(tileWidth * 0.75);

  // Map attachment position -> position among images, so tapping the Nth
  // thumbnail opens the Nth gallery page even when the message mixes images and
  // non-image links, or repeats a URI.
  const imageNumberByAttachment: number[] = [];
  let nextImageNumber = 0;
  attachments.forEach((uri) => {
    imageNumberByAttachment.push(isImageUri(uri) ? nextImageNumber++ : -1);
  });

  const openPreview = (index: number) => {
    setPreviewPage(index);
    setPreviewIndex(index);
  };
  const closePreview = () => setPreviewIndex(null);

  /**
   * Keep the "n / m" counter in sync with the visible page.
   *
   * Native reports the settled page through `onMomentumScrollEnd`, but
   * react-native-web's ScrollView only surfaces `onScroll` (it never emits
   * momentum events), so both callbacks feed this helper.
   */
  const syncPreviewPage = (offsetX: number) => {
    if (imageCount === 0 || windowWidth <= 0) return;
    const page = Math.max(
      0,
      Math.min(imageCount - 1, Math.round(offsetX / windowWidth)),
    );
    setPreviewPage((current) => (current === page ? current : page));
  };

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
                gap: GRID_GAP,
                marginBottom: hasBody ? 6 : 0,
                // Definite width is what makes flexWrap produce a grid.
                width: imageCount > 0 ? gridWidth : undefined,
              }}
            >
              {attachments.map((uri, index) => {
                const imageNumber = imageNumberByAttachment[index];
                return imageNumber >= 0 ? (
                  <TouchableOpacity
                    key={`${uri}-${index}`}
                    onPress={() => openPreview(imageNumber)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={
                      imageCount > 1
                        ? `View attachment ${imageNumber + 1} of ${imageCount}`
                        : "View attachment"
                    }
                  >
                    <Image
                      source={{ uri }}
                      style={{
                        width: tileWidth,
                        height: tileHeight,
                        borderRadius: 10,
                      }}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    key={`${uri}-${index}`}
                    onPress={() => Linking.openURL(uri)}
                    accessibilityRole="link"
                    accessibilityLabel="Open attachment"
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 10,
                      maxWidth: tileWidth > 0 ? tileWidth : 180,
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
                );
              })}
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
        visible={previewIndex !== null}
        transparent
        animationType="fade"
        onRequestClose={closePreview}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.92)" }}>
          <View
            style={{
              position: "absolute",
              top: 50,
              left: 20,
              right: 20,
              zIndex: 10,
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            {imageCount > 1 ? (
              <Text
                accessibilityLabel={`Image ${previewPage + 1} of ${imageCount}`}
                style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}
              >
                {previewPage + 1} / {imageCount}
              </Text>
            ) : (
              <View />
            )}
            <TouchableOpacity
              onPress={closePreview}
              accessibilityRole="button"
              accessibilityLabel="Close attachment preview"
            >
              <Text
                style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "600" }}
              >
                Close
              </Text>
            </TouchableOpacity>
          </View>

          {previewIndex !== null ? (
            <FlatList
              data={imageAttachments}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(uri, index) => `${uri}-${index}`}
              // Each page is exactly one window wide; getItemLayout makes
              // initialScrollIndex land on the tapped image without a flash.
              initialScrollIndex={previewIndex}
              getItemLayout={(_, index) => ({
                length: windowWidth,
                offset: windowWidth * index,
                index,
              })}
              scrollEventThrottle={16}
              onScroll={(event) =>
                syncPreviewPage(event.nativeEvent.contentOffset.x)
              }
              onMomentumScrollEnd={(event) =>
                syncPreviewPage(event.nativeEvent.contentOffset.x)
              }
              style={{ flex: 1 }}
              renderItem={({ item }) => (
                <View
                  style={{
                    width: windowWidth,
                    height: "100%",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Image
                    source={{ uri: item }}
                    style={{ width: "100%", height: "85%" }}
                    resizeMode="contain"
                  />
                </View>
              )}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

export default MessageBubble;
