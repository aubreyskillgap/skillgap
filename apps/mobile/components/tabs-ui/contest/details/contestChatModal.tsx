import React, { useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  TouchableWithoutFeedback,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { widthPercentageToDP as wp, heightPercentageToDP as hp } from "react-native-responsive-screen";
import { 
  GestureHandlerRootView,  
  Gesture, 
  GestureDetector,
} from "react-native-gesture-handler";
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withSpring,
  interpolate,
  Extrapolation,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets"
import { useTheme } from "@/hooks/useThemeContext";
import { IContest, IContestChatMessage } from "@/services/contest";
import { SessionUser } from "@/services/user";
import { format } from "date-fns";
import * as Haptics from 'expo-haptics';
import { useContestChat } from "@/hooks/api/queries/useContestChat"

const { height: SCREEN_HEIGHT } = Dimensions.get("window");
const DISMISS_THRESHOLD = SCREEN_HEIGHT * 0.2;
const FADE_DISTANCE = SCREEN_HEIGHT * 0.4;
import { ActivityIndicator } from "react-native";
import { isToday, isYesterday, isSameDay, startOfDay } from "date-fns";
import Toast from "react-native-toast-message";

interface ContestChatModalProps {
  isVisible: boolean;
  contest: IContest | null;
  onClose: () => void;
  chat: {
    history: IContestChatMessage[];
    isLoading: boolean;
    isSending: boolean;
    sendMessage: (payload: { message?: string; attachments?: any[]; replyToId?: string }) => Promise<any>;
    hasNextPage: boolean | undefined;
    fetchNextPage: () => void;
    isFetchingNextPage: boolean;
    isConnected: boolean;
    typingUser: { userId: string; username: string; roles?: string[] } | null;
    sendTyping: (isTyping: boolean) => void;
  };
}


export const ContestChatModal: React.FC<ContestChatModalProps> = ({
  isVisible,
  contest,
  onClose,
  chat,
}) => {
  const { theme } = useTheme();
  const [message, setMessage] = useState("");
  const [evidence, setEvidence] = useState<any[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyTo, setReplyTo] = useState<IContestChatMessage | null>(null);
  const isDark = theme === true;
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const modalY = useSharedValue(0);

  const { 
    history, 
    isLoading, 
    isSending, 
    sendMessage,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isConnected,
    typingUser,
    sendTyping,
  } = chat;

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const handleTextChange = (text: string) => {
    setMessage(text);
    
    if (text.length > 0) {
      if (!isTypingRef.current) {
        sendTyping(true);
        isTypingRef.current = true;
      }
      
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      typingTimeoutRef.current = setTimeout(() => {
        sendTyping(false);
        isTypingRef.current = false;
      }, 3000);
    } else if (isTypingRef.current) {
      sendTyping(false);
      isTypingRef.current = false;
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    }
  };

  const onReply = (msg: IContestChatMessage) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setReplyTo(msg);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newEvidence = result.assets.map((asset) => ({
        uri: asset.uri,
        type: `image/${asset.uri.split(".").pop()}`,
        name: asset.uri.split("/").pop(),
      }));
      setEvidence((prev) => [...prev, ...newEvidence]);
    }
  };

  const addEmoji = (emoji: string) => {
    setMessage(prev => prev + emoji);
  };

  const handleSend = async () => {
    if ((!message.trim() && evidence.length === 0) || isSending) return;
    
    try {
      if (isTypingRef.current) {
        sendTyping(false);
        isTypingRef.current = false;
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      
      await sendMessage({
        message: message.trim() || undefined,
        attachments: evidence.length > 0 ? evidence : undefined,
        replyToId: replyTo?.id
      });
      setMessage("");
      setEvidence([]);
      setReplyTo(null);
      setShowEmojiPicker(false);
      
      // Scroll to bottom (index 0 in inverted list)
      setTimeout(() => {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      }, 100);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Message failed',
        text2: 'Could not send your message. Please try again.',
      });
    }
  };

  const groupMessages = (msgs: IContestChatMessage[]) => {
    if (msgs.length === 0) return [];
    
    const grouped: any[] = [];
    msgs.forEach((msg, index) => {
      grouped.push(msg);
      
      const currentMsgDate = new Date(msg.createdAt);
      const nextMsg = msgs[index + 1];
      
      if (nextMsg) {
        const nextMsgDate = new Date(nextMsg.createdAt);
        if (!isSameDay(currentMsgDate, nextMsgDate)) {
          grouped.push({ type: 'date-banner', date: currentMsgDate });
        }
      } else if (index === msgs.length - 1) {
        // Last message in the flattened array (oldest)
        grouped.push({ type: 'date-banner', date: currentMsgDate });
      }
    });
    
    return grouped;
  };

  const renderDateBanner = (date: Date) => {
    let label = format(date, "MMMM d, yyyy");
    if (isToday(date)) label = "Today";
    else if (isYesterday(date)) label = "Yesterday";

    return (
      <View style={styles.dateBanner}>
        <Text style={styles.dateLabel}>{label}</Text>
      </View>
    );
  };

  const renderMessage = ({ item }: { item: any }) => {
    if (item.type === 'date-banner') {
      return renderDateBanner(item.date);
    }

    const msg = item as IContestChatMessage;
    const isMe = msg.userId === SessionUser?.id;
    const isSystem = !msg.userId;

    const isAdmin = msg.user?.roles?.includes('admin') || msg.user?.roles?.includes('super admin');

    return (
      <SwipeableRow onReply={() => onReply(msg)}>
        <View style={[
          styles.msgRow, 
          isMe ? styles.myMsgRow : styles.otherMsgRow,
          isAdmin && !isMe && styles.adminMsgRow
        ]}>
          {!isMe && (
            <Image 
              source={{ uri: msg.user?.image || "https://res.cloudinary.com/skillgap/image/upload/v17112345/default-avatar.png" }} 
              style={styles.avatar} 
            />
          )}
          <View style={[
            styles.bubble, 
            isMe ? styles.myBubble : styles.otherBubble,
            isAdmin && !isMe && styles.adminBubble
          ]}>
            {!isMe && (
              <Text style={[styles.senderName, isAdmin && styles.adminSenderName]}>
                {isAdmin ? "Admin" : (msg.user?.username || "System")}
                {isAdmin && " • Official"}
              </Text>
            )}
            {msg.replyTo && (
              <View style={[styles.replyBubble, isMe && styles.myReplyBubble]}>
                <Text style={[styles.replySender, isMe && styles.myReplySender]}>{msg.replyTo.user?.username || "Participant"}</Text>
                <Text style={[styles.replyText, isMe && styles.myReplyText]} numberOfLines={1}>{msg.replyTo.message}</Text>
              </View>
            )}
            {msg.attachments && msg.attachments.length > 0 && (
              <View style={styles.msgAttachments}>
                {msg.attachments.map((url, i) => (
                  <TouchableOpacity key={i} onPress={() => setPreviewImage(url)}>
                    <Image source={{ uri: url }} style={styles.msgImage} resizeMode="cover" />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {msg.message && (
              <Text style={[
                styles.msgText, 
                isMe && styles.myMsgText,
                isAdmin && !isMe && styles.adminMsgText
              ]}>
                {msg.message}
              </Text>
            )}
            <Text style={[styles.timeText, isMe && styles.myTimeText]}>
              {format(new Date(msg.createdAt), "HH:mm")}
            </Text>
          </View>
          {isMe && (
            <Image 
              source={{ uri: SessionUser?.image || "https://res.cloudinary.com/skillgap/image/upload/v17112345/default-avatar.png" }} 
              style={styles.myAvatar} 
            />
          )}
        </View>
      </SwipeableRow>
    );
  };

  const COMMON_EMOJIS = ["🎮", "🏆", "🔥", "🤝", "😂", "🚀", "💥", "👀", "🙌", "💯", "⚽", "🏀", "🕹️", "💻", "✨", "😎"];

  const styles = createStyles(isDark);

  const modalAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: modalY.value }],
  }));

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      modalY.value,
      [0, FADE_DISTANCE],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (event.translationY > 0) {
        modalY.value = event.translationY;
      }
    })
    .onEnd((event) => {
      if (event.translationY > DISMISS_THRESHOLD || event.velocityY > 500) {
        modalY.value = withSpring(SCREEN_HEIGHT, { velocity: event.velocityY }, () => {
          scheduleOnRN(onClose);
        });
      } else {
        modalY.value = withSpring(0);
      }
    });

  // Reset modalY when it becomes visible
  React.useEffect(() => {
    if (isVisible) {
      modalY.value = 0;
    }
  }, [isVisible]);

  return (
    <Modal
      visible={isVisible}
      animationType="slide"
      transparent={true}
      statusBarTranslucent={true}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[styles.overlay, overlayAnimatedStyle]}>
          <TouchableWithoutFeedback onPress={onClose}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>

          <Animated.View style={[styles.container, modalAnimatedStyle]}>
            <GestureDetector gesture={panGesture}>
              <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View>
                    <Text style={styles.title}>Contest Chat</Text>
                    <Text style={styles.subtitle}>Discuss with participants</Text>
                  </View>
                  {/* <View style={[styles.statusDot, isConnected ? styles.onlineDot : styles.offlineDot]} /> */}
                </View>
                <TouchableOpacity onPress={onClose}>
                  <Ionicons name="close" size={24} color={isDark ? "#fff" : "#000"} />
                </TouchableOpacity>
              </View>
            </GestureDetector>

            {isLoading && history.length === 0 ? (
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center", marginTop: 40 }}>
                <ActivityIndicator color="#1D9BF0" size="large" />
              </View>
            ) : (
              <View style={{ flex: 1 }}>
                <FlatList
                  ref={flatListRef}
                  data={groupMessages(history)}
                  renderItem={renderMessage}
                  keyExtractor={(item, index) => item.id || `banner-${index}`}
                  inverted
                  showsVerticalScrollIndicator={false}
                  style={styles.chatArea}
                  contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end" }}
                  onEndReached={() => {
                    if (hasNextPage && !isFetchingNextPage) {
                      fetchNextPage();
                    }
                  }}
                  onEndReachedThreshold={0.5}
                  ListFooterComponent={() =>
                    isFetchingNextPage ? (
                      <View style={{ paddingVertical: 10 }}>
                        <ActivityIndicator color="#1D9BF0" size="small" />
                      </View>
                    ) : null
                  }
                />
                {typingUser && (
                  <View style={styles.typingIndicator}>
                    <Text style={styles.typingText}>
                      {typingUser.roles?.includes('admin') || typingUser.roles?.includes('super admin') 
                        ? "Admin is typing..." 
                        : `${typingUser.username} is typing...`}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View style={styles.inputContainer}>
              {replyTo && (
                <View style={styles.replyPreview}>
                  <View style={styles.replyBar} />
                  <View style={styles.replyContent}>
                    <Text style={styles.replyingToName}>Replying to {replyTo.user?.username || "Participant"}</Text>
                    <Text style={styles.replyingToMsg} numberOfLines={1}>
                      {replyTo.message}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setReplyTo(null)} style={styles.closeReply}>
                    <Ionicons name="close-circle" size={20} color="#9ca3af" />
                  </TouchableOpacity>
                </View>
              )}
              {evidence.length > 0 && (
                <View style={styles.attachmentPreview}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {evidence.map((item, index) => (
                      <View key={index} style={styles.previewItem}>
                        <Image source={{ uri: item.uri }} style={styles.previewImage} />
                        <TouchableOpacity
                          style={styles.removePreview}
                          onPress={() => setEvidence((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Ionicons name="close-circle" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {showEmojiPicker && (
                <View style={styles.emojiPicker}>
                  <View style={styles.emojiGrid}>
                    {COMMON_EMOJIS.map((emoji) => (
                      <TouchableOpacity key={emoji} onPress={() => addEmoji(emoji)} style={styles.emojiItem}>
                        <Text style={styles.emojiText}>{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.footerRow}>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Type a message..."
                    placeholderTextColor="#9ca3af"
                    multiline
                    value={message}
                    onChangeText={handleTextChange}
                    onFocus={() => setShowEmojiPicker(false)}
                  />
                  <TouchableOpacity style={styles.actionBtn} onPress={() => setShowEmojiPicker(!showEmojiPicker)}>
                    <Ionicons name={showEmojiPicker ? "keypad" : "happy-outline"} size={22} color="#1D9BF0" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionBtn} onPress={pickImage}>
                    <Ionicons name="attach-outline" size={24} color="#1D9BF0" />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    (isSending || (!message.trim() && evidence.length === 0)) && { opacity: 0.6 },
                  ]}
                  onPress={handleSend}
                  disabled={isSending || (!message.trim() && evidence.length === 0)}
                >
                  {isSending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Ionicons name="send" size={20} color="#fff" />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </Animated.View>
        </Animated.View>

        {/* Image Preview Modal */}
        <Modal visible={!!previewImage} transparent={true} animationType="fade">
          <View style={styles.previewOverlay}>
            <TouchableOpacity style={styles.closePreviewBtn} onPress={() => setPreviewImage(null)}>
              <Ionicons name="close-circle" size={40} color="#fff" />
            </TouchableOpacity>
            {previewImage && <Image source={{ uri: previewImage }} style={styles.fullImage} resizeMode="contain" />}
          </View>
        </Modal>
      </GestureHandlerRootView>
    </Modal>
  );
};

const createStyles = (isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "flex-end",
    },
    container: {
      backgroundColor: isDark ? "#141414" : "#fff",
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      height: hp("80%"),
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 15,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? "#262626" : "#f1f1f1",
    },
    title: {
      fontSize: 20,
      fontWeight: "bold",
      color: isDark ? "#fff" : "#000",
    },
    subtitle: {
      fontSize: 12,
      color: "#9ca3af",
      marginTop: 2,
    },
    chatArea: {
      flex: 1,
      marginBottom: 10,
    },
    msgRow: {
      flexDirection: "row",
      marginBottom: 12,
      maxWidth: "85%",
    },
    myMsgRow: {
      alignSelf: "flex-end",
    },
    otherMsgRow: {
      alignSelf: "flex-start",
    },
    adminMsgRow: {
      alignSelf: "center",
      width: "80%",
      maxWidth: "80%",
    },
    avatar: {
      width: 28,
      height: 28,
      borderRadius: 14,
      marginRight: 8,
      alignSelf: "flex-end",
    },
    adminBubble: {
      backgroundColor: isDark ? "rgba(29, 155, 240, 0.15)" : "#E1F0FA",
      borderWidth: 1,
      borderColor: "rgba(29, 155, 240, 0.3)",
      borderRadius: 12,
      width: "100%",
      alignItems: "center",
    },
    adminSenderName: {
      color: "#1D9BF0",
    },
    myAvatar: {
      width: 28,
      height: 28,
      borderRadius: 14,
      marginLeft: 8,
      alignSelf: "flex-end",
    },
    bubble: {
      borderRadius: 16,
      padding: 12,
    },
    myBubble: {
      backgroundColor: "#1D9BF0",
      borderBottomRightRadius: 4,
    },
    otherBubble: {
      backgroundColor: isDark ? "#262626" : "#f1f1f1",
      borderBottomLeftRadius: 4,
    },
    senderName: {
      fontSize: 10,
      fontWeight: "700",
      color: "#9ca3af",
      marginBottom: 2,
    },
    adminMsgText: {
      textAlign: "left",
      fontWeight: "500",
    },
    msgText: {
      fontSize: 14,
      color: isDark ? "#fff" : "#000",
      lineHeight: 20,
    },
    myMsgText: {
      color: "#fff",
    },
    timeText: {
      fontSize: 10,
    //   fontWeight: "500",
      color: "#9ca3af",
      alignSelf: "flex-end",
      marginTop: 4,
    },
    myTimeText: {
      color: "rgba(255,255,255,0.7)",
    },
    inputContainer: {
      paddingBottom: Platform.OS === "ios" ? 20 : 0,
    },
    inputRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "#1A1A1A" : "#F3F4F6",
      borderRadius: 24,
      paddingLeft: 16,
      paddingRight: 8,
      marginRight: 10,
    },
    footerRow: {
      flexDirection: "row",
      alignItems: "flex-end",
    },
    actionBtn: {
      padding: 6,
    },
    textInput: {
      flex: 1,
      paddingVertical: 10,
      paddingHorizontal: 8,
      color: isDark ? "#fff" : "#000",
      maxHeight: 100,
    },
    sendBtn: {
      backgroundColor: "#1D9BF0",
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: "center",
      alignItems: "center",
    },
    emojiPicker: {
      backgroundColor: isDark ? "#1A1A1A" : "#F3F4F6",
      borderRadius: 16,
      marginBottom: 10,
      padding: 10,
    },
    emojiGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
    },
    emojiItem: {
      padding: 8,
    },
    emojiText: {
      fontSize: 24,
    },
    attachmentPreview: {
      marginBottom: 10,
      flexDirection: "row",
    },
    previewItem: {
      marginRight: 10,
      position: "relative",
    },
    previewImage: {
      width: 50,
      height: 50,
      borderRadius: 8,
    },
    removePreview: {
      position: "absolute",
      top: -2,
      right: -5,
      backgroundColor: isDark ? "#141414" : "#fff",
      borderRadius: 10,
    },
    replyBubble: {
      backgroundColor: "rgba(0,0,0,0.05)",
      padding: 8,
      borderRadius: 8,
      borderLeftWidth: 3,
      borderLeftColor: "#1D9BF0",
      marginBottom: 6,
    },
    replySender: {
      fontSize: 10,
      fontWeight: "bold",
      color: "#1D9BF0",
      marginBottom: 2,
    },
    replyText: {
      fontSize: 12,
      color: "#9ca3af",
    },
    myReplyBubble: {
      backgroundColor: "rgba(255,255,255,0.15)",
      borderLeftColor: "#fff",
    },
    myReplySender: {
      color: "#fff",
    },
    myReplyText: {
      color: "rgba(255,255,255,0.8)",
    },
    replyPreview: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "#1A1A1A" : "#F3F4F6",
      padding: 10,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      marginBottom: -1,
      borderWidth: 1,
      borderColor: isDark ? "#262626" : "#e5e7eb",
    },
    replyBar: {
      width: 4,
      height: "100%",
      backgroundColor: "#1D9BF0",
      borderRadius: 2,
      marginRight: 10,
    },
    replyContent: {
      flex: 1,
    },
    replyingToName: {
      fontSize: 12,
      fontWeight: "bold",
      color: "#1D9BF0",
    },
    replyingToMsg: {
      fontSize: 12,
      color: "#9ca3af",
    },
    closeReply: {
      padding: 4,
    },
    msgAttachments: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      marginTop: 4,
      marginBottom: 4,
    },
    msgImage: {
      width: 130,
      height: 100,
      borderRadius: 8,
      marginRight: 4,
      marginBottom: 4,
    },
    dateBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginVertical: 16,
    },
    dateLine: {
      flex: 1,
      height: 1,
      backgroundColor: isDark ? "#262626" : "#e5e7eb",
    },
    dateLabel: {
      fontSize: 10,
      fontWeight: "600",
      color: "#1D9BF0",
      paddingHorizontal: 12,
      textTransform: "uppercase",
    },
    previewOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.9)",
      justifyContent: "center",
      alignItems: "center",
    },
    closePreviewBtn: {
      position: "absolute",
      top: 50,
      right: 20,
      zIndex: 10,
    },
    fullImage: {
      width: "100%",
      height: "80%",
    },
    systemMsgContainer: {
      alignItems: "center",
      marginVertical: 10,
      width: "100%",
    },
    systemMsgBubble: {
      backgroundColor: isDark ? "#1D1F20" : "#E7F4FD",
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 12,
    },
    systemMsgText: {
      fontSize: 12,
      fontWeight: "400",
      color: "#1D9BF0",
      fontStyle: "italic",
      textAlign: "center",
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginLeft: 8,
      marginTop: -8,
    },
    onlineDot: {
      backgroundColor: "#10B981",
    },
    offlineDot: {
      backgroundColor: "#EF4444",
    },
    typingIndicator: {
      paddingHorizontal: 16,
      paddingVertical: 4,
      position: 'absolute',
      bottom: 0,
    },
    typingText: {
      fontSize: 11,
      color: "#9ca3af",
      fontStyle: "italic",
    },
  });

const SwipeableRow: React.FC<{ children: React.ReactNode; onReply: () => void }> = ({ children, onReply }) => {
  const translateX = useSharedValue(0);
  const { theme } = useTheme();
  const isDark = theme === true;

  const panGesture = Gesture.Pan()
    .activeOffsetX(10)
    .onUpdate((event) => {
      // Limit swipe to right side, max 80px
      translateX.value = Math.max(0, Math.min(event.translationX, 80));
    })
    .onEnd(() => {
      if (translateX.value >= 60) {
        scheduleOnRN(onReply);
      }
      translateX.value = withSpring(0);
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const iconStyle = useAnimatedStyle(() => {
    const opacity = interpolate(translateX.value, [0, 40], [0, 1], Extrapolation.CLAMP);
    const scale = interpolate(translateX.value, [0, 40], [0.5, 1], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={{ position: "relative" }}>
        <Animated.View style={[{ position: "absolute", left: -40, top: "25%", height: 32, width: 32, justifyContent: "center", alignItems: "center" }, iconStyle]}>
           <Ionicons name="arrow-undo" size={20} color={isDark ? "#fff" : "#1D9BF0"} />
        </Animated.View>
        <Animated.View style={animatedStyle}>{children}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
};
