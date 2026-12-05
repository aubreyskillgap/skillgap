import React, { useState, useRef } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Video, ResizeMode } from "expo-av";
import { useTheme } from "@/hooks/useThemeContext";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import { useDisputeHistory } from "@/hooks/api/queries/useDisputeHistory";
import { IContest } from "@/services/contest";
import { format } from "date-fns";
import { SessionUser } from "@/services/user";
import { useDisputeChat } from "@/hooks/useDisputeChat";

interface DisputeModalProps {
  isVisible: boolean;
  contestId: string;
  contest: IContest | null;
  onClose: () => void;
  onSubmit: (data: { description: string; evidence: any[] }) => void;
  isLoading: boolean;
}

export const DisputeModal: React.FC<DisputeModalProps> = ({
  isVisible,
  contestId,
  contest,
  onClose,
  onSubmit,
  isLoading,
}) => {
  const { theme } = useTheme();
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<any[]>([]);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const hasDispute = contest?.state === "disputed";
  const { sendTyping, typingUser, history: messages, isLoading: isHistoryLoading, sendMessage, isSending: isMessageSending } = useDisputeChat(contest?.id, isVisible);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Required", "We need access to your gallery to upload evidence.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets) {
        const newEvidence = result.assets.map((asset) => {
          const { uri, type } = asset;
          const fileName = uri.split("/").pop() || `evidence-${Date.now()}.${type === 'video' ? 'mp4' : 'jpg'}`;
          const match = /\.(\w+)$/.exec(fileName);
          const ext = match ? match[1] : (type === 'video' ? 'mp4' : 'jpeg');
          const fileType = `${type}/${ext}`;

          return {
            uri,
            type: fileType,
            name: fileName,
            isVideo: type === "video",
          };
        });

        setEvidence((prev) => [...prev, ...newEvidence]);
      }
    } catch (error) {
      Alert.alert("Error", "Failed to pick images.");
    }
  };

  const removeImage = (index: number) => {
    setEvidence((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!description.trim() && evidence.length === 0) {
      return;
    }
    
    if (isTypingRef.current) {
      sendTyping(false);
      isTypingRef.current = false;
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    
    try {
      if (messages.length > 0) {
        // Subsequent message using optimized endpoint
        await sendMessage({ message: description, evidence });
      } else {
        // Initiate dispute using contest endpoint
        onSubmit({ description, evidence });
      }
      
      setDescription("");
      setEvidence([]);
    } catch (error) {
      console.error("Failed to submit dispute update:", error);
    }
  };

  const styles = createStyles(theme === true);

  return (
    <Modal visible={isVisible} animationType="slide" transparent={true}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View style={styles.overlay}>
          <View style={styles.container}>
            <View style={styles.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.title}>Dispute Contest</Text>
                  {/* <View style={[styles.statusDot, isConnected ? styles.onlineDot : styles.offlineDot]} /> */}
                </View>
                {messages.length > 0 && (
                   <Text style={styles.subtitle}>History and updates</Text>
                )}
              <TouchableOpacity onPress={onClose} disabled={isLoading}>
                <Ionicons name="close" size={24} color={theme === true ? "#fff" : "#000"} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.historyArea} 
              showsVerticalScrollIndicator={false}
              ref={scrollRef}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            >
              {isHistoryLoading ? (
                <ActivityIndicator style={{ marginTop: 20 }} />
              ) : (
                messages.map((msg, idx) => {
                  const isMe = msg.userId === SessionUser?.id;
                  const isSystem = !msg.userId;
                  
                  // Group teammates with the current user on the right side
                  const isTeammate = contest?.isTeamBased && contest.teams?.some(t => 
                    t.participants?.some(p => p.userId === SessionUser?.id) &&
                    t.participants?.some(p => p.userId === msg.userId)
                  );
                  
                  const isRightSide = isMe || isTeammate;
                  const isAdmin = ((msg.user as any)?.roles?.includes('admin') || (msg.user as any)?.roles?.includes('super admin'));
                  console.log(`Message user: `, msg.user)

                  return (
                    <View 
                      key={msg.id || idx} 
                      style={[
                        styles.msgRow, 
                        isRightSide ? styles.myMsgRow : styles.otherMsgRow,
                        isSystem && styles.systemMsgRow,
                        isAdmin && !isRightSide && styles.adminMsgRow
                      ]}
                    >
                      {!isSystem && !isRightSide && !isAdmin && (
                         <Image 
                           source={{ uri: msg.user?.image || "https://res.cloudinary.com/skillgap/image/upload/v17112345/default-avatar.png" }} 
                           style={styles.avatar} 
                         />
                      )}
                      <View style={[
                        styles.bubble, 
                        isRightSide ? styles.myBubble : styles.otherBubble,
                        isSystem && styles.systemBubble,
                        isAdmin && !isRightSide && styles.adminBubble
                      ]}>
                        {!isSystem && !isMe && (
                          <Text style={[styles.senderName, isAdmin && styles.adminSenderName]}>
                            {isAdmin ? "Admin" : (msg.user?.username || "Participant")} 
                            {isTeammate ? " (Teammate)" : ""}
                          </Text>
                        )}
                        <Text style={[
                          styles.msgText, 
                          isRightSide && styles.myMsgText, 
                          isSystem && styles.systemText,
                          isAdmin && !isRightSide && styles.adminMsgText
                        ]}>
                          {msg.message}
                        </Text>
                        {msg.evidence && msg.evidence.length > 0 && (
                          <ScrollView horizontal style={styles.msgEvidence}>
                            {msg.evidence.map((url, i) => {
                              const isVideoUrl = url.match(/\.(mp4|mov|webm)$/i);
                              return (
                                <TouchableOpacity key={i} onPress={() => setSelectedImageUrl(url)}>
                                  {isVideoUrl ? (
                                    <View style={[styles.msgImage, { backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }]}>
                                      <Ionicons name="play-circle" size={40} color="#fff" />
                                    </View>
                                  ) : (
                                    <Image source={{ uri: url }} style={styles.msgImage} />
                                  )}
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        )}
                        <Text style={[styles.timeText, isRightSide && styles.myTimeText]}>
                          {format(new Date(msg.createdAt), "HH:mm")}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}

              {typingUser && (
                <View style={styles.typingIndicator}>
                  <Text style={styles.typingText}>
                    {typingUser.roles?.includes('admin') || typingUser.roles?.includes('super admin') 
                      ? "Admin is typing..." 
                      : `${typingUser.username} is typing...`}
                  </Text>
                </View>
              )}

              {!isHistoryLoading && messages.length === 0 && (
                <View style={styles.emptyState}>
                   <Ionicons name="chatbubbles-outline" size={48} color="#9ca3af" />
                   <Text style={styles.emptyTitle}>Start a dispute</Text>
                   <Text style={styles.emptyDesc}>Provide details and evidence to support your claim.</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.inputContainer}>
              {evidence.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.evidenceList}>
                  {evidence.map((item, index) => (
                    <View key={index} style={styles.imageWrapper}>
                      {item.isVideo ? (
                        <View style={[styles.previewImage, { backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }]}>
                          <Ionicons name="play-circle" size={30} color="#fff" />
                        </View>
                      ) : (
                        <Image source={{ uri: item.uri }} style={styles.previewImage} />
                      )}
                      <TouchableOpacity
                        style={styles.removeBadge}
                        onPress={() => removeImage(index)}
                      >
                        <Ionicons name="close-circle" size={20} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}

              <View style={styles.inputRow}>
                <TextInput
                  style={styles.textInput}
                  placeholder="New update or details..."
                  placeholderTextColor="#9ca3af"
                  multiline
                  value={description}
                  onChangeText={(text) => {
                    setDescription(text);
                    if (!isTypingRef.current) {
                      sendTyping(true);
                      isTypingRef.current = true;
                    }
                    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                    typingTimeoutRef.current = setTimeout(() => {
                      sendTyping(false);
                      isTypingRef.current = false;
                    }, 3000);
                  }}
                />
                <TouchableOpacity onPress={pickImage} style={styles.attachBtn}>
                  <Ionicons name="attach" size={24} color="#1D9BF0" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, ((!description.trim() && evidence.length === 0) || isLoading || isMessageSending) && styles.disabledBtn]}
                onPress={handleSubmit}
                disabled={isLoading || isMessageSending || (!description.trim() && evidence.length === 0)}
              >
                {isLoading || isMessageSending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitText}>
                    {messages.length > 0 ? "Update Dispute" : "Start Dispute"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Full Screen Image/Video Viewer */}
      <Modal visible={!!selectedImageUrl} transparent={true} animationType="fade">
        <View style={styles.fullScreenOverlay}>
          <TouchableOpacity 
            style={styles.fullScreenClose} 
            onPress={() => setSelectedImageUrl(null)}
          >
            <Ionicons name="close" size={32} color="#fff" />
          </TouchableOpacity>
          {selectedImageUrl && selectedImageUrl.match(/\.(mp4|mov|webm)$/i) ? (
            <Video
              source={{ uri: selectedImageUrl }}
              style={styles.fullScreenImage}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              isLooping
              shouldPlay
            />
          ) : selectedImageUrl ? (
            <Image 
              source={{ uri: selectedImageUrl }} 
              style={styles.fullScreenImage} 
              resizeMode="contain" 
            />
          ) : null}
        </View>
      </Modal>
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
      height: hp("85%"),
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 15,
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
    historyArea: {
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
    systemMsgRow: {
      alignSelf: "center",
      maxWidth: "90%",
    },
    adminMsgRow: {
      alignSelf: "center",
      width: "80%",
      maxWidth: "80%",
    },
    avatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      marginRight: 8,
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
    systemBubble: {
      backgroundColor: "transparent",
      alignItems: "center",
    },
    adminBubble: {
      backgroundColor: isDark ? "rgba(29, 155, 240, 0.15)" : "#E1F0FA",
      borderWidth: 1,
      borderColor: "rgba(29, 155, 240, 0.3)",
      borderRadius: 12,
      width: "100%",
      alignItems: "flex-start",
    },
    senderName: {
      fontSize: 10,
      fontWeight: "700",
      color: "#9ca3af",
      marginBottom: 2,
    },
    adminSenderName: {
      color: "#1D9BF0",
    },
    msgText: {
      fontSize: 14,
      color: isDark ? "#fff" : "#000",
      lineHeight: 20,
    },
    myMsgText: {
      color: "#fff",
    },
    adminMsgText: {
      textAlign: "left",
      fontWeight: "500",
    },
    systemText: {
      color: "#9ca3af",
      fontStyle: "italic",
      textAlign: "center",
      fontSize: 12,
    },
    msgEvidence: {
      marginTop: 8,
      flexDirection: "row",
    },
    msgImage: {
      width: 120,
      height: 80,
      borderRadius: 8,
      marginRight: 8,
    },
    timeText: {
      fontSize: 8,
      color: "#9ca3af",
      alignSelf: "flex-end",
      marginTop: 4,
    },
    myTimeText: {
      color: "rgba(255,255,255,0.7)",
    },
    emptyState: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      marginTop: 50,
      padding: 20,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: isDark ? "#fff" : "#000",
      marginTop: 16,
    },
    emptyDesc: {
      fontSize: 14,
      color: "#9ca3af",
      textAlign: "center",
      marginTop: 8,
    },
    inputContainer: {
      borderTopWidth: 1,
      borderColor: isDark ? "#262626" : "#f1f1f1",
      paddingTop: 15,
      paddingBottom: Platform.OS === "ios" ? 10 : 0,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "#1A1A1A" : "#F3F4F6",
      borderRadius: 24,
      paddingLeft: 16,
      paddingRight: 8,
      marginBottom: 15,
    },
    textInput: {
      flex: 1,
      paddingVertical: 10,
      color: isDark ? "#fff" : "#000",
      maxHeight: 100,
    },
    attachBtn: {
      padding: 8,
    },
    evidenceList: {
      flexDirection: "row",
      marginBottom: 15,
    },
    imageWrapper: {
      marginRight: 12,
      position: "relative",
    },
    previewImage: {
      width: 60,
      height: 60,
      borderRadius: 8,
    },
    removeBadge: {
      position: "absolute",
      top: 0,
      right: -5,
      backgroundColor: isDark ? "#141414" : "#fff",
      borderRadius: 10,
    },
    submitBtn: {
      backgroundColor: "#1D9BF0",
      height: 50,
      borderRadius: 100,
      justifyContent: "center",
      alignItems: "center",
    },
    disabledBtn: {
      backgroundColor: "#9CA3AF",
    },
    submitText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    fullScreenOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.95)",
      justifyContent: "center",
      alignItems: "center",
    },
    fullScreenClose: {
      position: "absolute",
      top: Platform.OS === "ios" ? 60 : 40,
      right: 20,
      zIndex: 10,
      padding: 10,
    },
    fullScreenImage: {
      width: "100%",
      height: "80%",
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    onlineDot: {
      backgroundColor: "#10B981",
    },
    offlineDot: {
      backgroundColor: "#EF4444",
    },
    typingIndicator: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 4,
      marginBottom: 4,
    },
    typingText: {
      fontSize: 12,
      color: "#9ca3af",
      fontStyle: "italic",
    },
  });
