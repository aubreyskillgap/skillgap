import React from "react";
import {
  Modal,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  Pressable,
  Linking,
} from "react-native";
import { BlurView } from "expo-blur";
import { useTheme } from "@/hooks/useThemeContext";
import { useUser } from "@/hooks/api/queries/useUser";
import { useProfileModalStore } from "@/services/profileModalStore";
import { useSessionStore } from "@/services/user";
import { usePresence } from "@/hooks/usePresence";
import { useBlocks } from "@/hooks/api/queries/useBlocks";
import { Router } from "@/services/router";
import { chatRoute } from "@/services/chat";
import NetworkImage from "./networkImage";
import { Media } from "@/services/media";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { widthPercentageToDP as wp, heightPercentageToDP as hp } from "react-native-responsive-screen";

type SocialType = "twitter" | "instagram" | "tikTok" | "youtube" | "facebook";

/** Fixed render order for the social-handles row (D-13). */
const SOCIAL_ORDER: SocialType[] = ["twitter", "instagram", "tikTok", "youtube", "facebook"];

const SOCIAL_LABELS: Record<SocialType, string> = {
  twitter: "Open Twitter profile",
  instagram: "Open Instagram profile",
  tikTok: "Open TikTok profile",
  youtube: "Open YouTube profile",
  facebook: "Open Facebook profile",
};

/** Hosts a platform icon is allowed to open, per social type (WR-06). */
const SOCIAL_ALLOWED_HOSTS: Record<SocialType, string[]> = {
  twitter: ["twitter.com", "x.com"],
  instagram: ["instagram.com"],
  tikTok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
  facebook: ["facebook.com"],
};

/**
 * Normalize a stored social handle to an explicit platform URL before opening.
 * A value that already looks like an absolute URL is only accepted when its
 * host is the platform's own domain — otherwise the profile owner could point a
 * labelled social icon at an arbitrary external site (open-redirect/phishing).
 * A bare handle (optionally prefixed with `@`) is mapped to the per-platform
 * template. Returns null for an empty or disallowed handle so nothing is opened.
 */
export const normalizeSocialUrl = (
  type: SocialType,
  handle: string | null | undefined,
): string | null => {
  const trimmed = handle?.trim();
  if (!trimmed) return null;

  const absolute = trimmed.match(/^https?:\/\/([^/?#]+)/i);
  if (absolute) {
    const host = absolute[1]
      .replace(/^.*@/, "") // drop any userinfo
      .split(":")[0] // drop any port
      .replace(/^www\./i, "")
      .toLowerCase();
    return SOCIAL_ALLOWED_HOSTS[type].includes(host) ? trimmed : null;
  }

  const username = trimmed.replace(/^@/, "");
  switch (type) {
    case "twitter":
      return `https://twitter.com/${username}`;
    case "instagram":
      return `https://instagram.com/${username}`;
    case "facebook":
      return `https://facebook.com/${username}`;
    case "tikTok":
      return `https://www.tiktok.com/@${username}`;
    case "youtube":
      return `https://www.youtube.com/@${username}`;
    default:
      return null;
  }
};

const UserProfileModal = () => {
  const { theme } = useTheme();
  const { isVisible, userId, hideProfile } = useProfileModalStore();
  const { data: user, isLoading } = useUser(userId || undefined);
  const currentUser = useSessionStore((state) => state.user);
  const presence = usePresence(userId ? [userId] : []);
  const { data: blocksData } = useBlocks(1, 50);

  if (!isVisible) return null;

  const isMe = currentUser?.id === user?.id;
  const isOnline = userId ? presence[userId] : false;
  // Defense-in-depth: hide the Message CTA for a counterparty the caller has
  // blocked (the server independently re-checks mutual block/membership).
  const isBlocked = (blocksData?.data ?? []).some(
    (block: { blocked?: { id?: string } }) => block.blocked?.id === user?.id,
  );

  const renderSocialIcon = (type: SocialType, value: string | null | undefined) => {
    if (!value) return null;

    let iconSource;
    switch (type) {
      case "twitter":
        iconSource = require("@/assets/icons/twitter.png");
        break;
      case "instagram":
        iconSource = require("@/assets/icons/instagram.png");
        break;
      case "tikTok":
        iconSource = require("@/assets/icons/tiktok.png");
        break;
      case "facebook":
        iconSource = require("@/assets/icons/facebook-icon.png");
        break;
      case "youtube":
        iconSource = require("@/assets/icons/youtube.png");
        break;
      default:
        return null;
    }

    const handlePress = () => {
      const url = normalizeSocialUrl(type, value);
      if (!url) return;
      Linking.canOpenURL(url)
        .then((supported) => {
          if (supported) {
            return Linking.openURL(url);
          }
        })
        .catch(() => {
          // A rejected canOpenURL/openURL must never surface as an unhandled
          // promise rejection (WR-06).
        });
    };

    return (
      <TouchableOpacity
        key={type}
        style={styles.socialIconContainer}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={SOCIAL_LABELS[type]}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Image source={iconSource} style={styles.socialIcon} />
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={isVisible}
      onRequestClose={hideProfile}
      statusBarTranslucent={true}
    >
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={hideProfile}>
          <BlurView intensity={10} tint={theme === false ? "light" : "dark"} style={StyleSheet.absoluteFill} />
        </Pressable>
        
        <View style={[styles.modalContainer, { backgroundColor: theme === false ? "#FAFAFA" : "#131315" }]}>
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#1D9BF0" />
            </View>
          ) : user ? (
            <>
              <TouchableOpacity
                style={styles.backButton}
                onPress={hideProfile}
              >
                <ChevronLeftIcon size={24} color="#FFF" />
              </TouchableOpacity>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
                {/* Header Background */}
                <View style={styles.headerBackground}>
                  <NetworkImage
                    uri={Media.GetProfileImageUris(user.backgroundImage).original}
                    loadingUri={require("@/assets/images/profile-bg.png")} // Fallback background
                    style={styles.backgroundImage}
                  />
                </View>

                {/* Profile Section */}
                <View style={styles.profileInfoContainer}>
                  <View style={styles.avatarContainer}>
                    <NetworkImage
                      uri={Media.GetProfileImageUris(user.image).medium}
                      loadingUri={require("@/assets/images/profile-img.png")}
                      style={[styles.avatar, { borderColor: theme === false ? "#FFF" : "#313335" }]}
                    />
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: isOnline ? "#22C55E" : "#94A3B8" },
                      ]}
                    />
                  </View>

                  <View style={[styles.detailsCard, { backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20", borderColor: theme === false ? "#E7F4FD" : "#27292B" }]}>
                    <View style={styles.nameRow}>
                      <View>
                        <Text style={[styles.fullName, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>
                          {user.firstname} {user.lastname}
                        </Text>
                        <Text style={[styles.username, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>@{user.username}</Text>
                      </View>
                      <View style={styles.socialLinks}>
                        {user.socials &&
                          SOCIAL_ORDER.map((type) => renderSocialIcon(type, user.socials?.[type]))}
                      </View>
                    </View>

                    {/* Stats */}
                    <View style={styles.statsContainer}>
                      <View style={styles.statBox}>
                        <Text style={[styles.statLabel, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>No. of disputes</Text>
                        <Text style={[styles.statValue, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>
                          {user._count?.disputes || 0}
                        </Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statLabel, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>No. of Contest</Text>
                        <Text style={[styles.statValue, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>
                          {user._count?.contests || 0}
                        </Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statLabel, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>No. of Wins</Text>
                        <Text style={[styles.statValue, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>
                          {user.wins || 0}
                        </Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={[styles.statLabel, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>No. of Loses</Text>
                        <Text style={[styles.statValue, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>
                          {user.losses || 0}
                        </Text>
                      </View>
                    </View>

                    {/* Last game (CHAT-02 / D-16) — hidden when null. */}
                    {user.lastGame ? (
                      <TouchableOpacity
                        activeOpacity={user.lastGame.viewable ? 0.7 : 1}
                        disabled={!user.lastGame.viewable}
                        accessibilityRole="button"
                        accessibilityLabel="Last game"
                        onPress={() => {
                          const game = user.lastGame;
                          if (!game || !game.viewable) return;
                          hideProfile();
                          Router.push(
                            `/(tabs)/components/contest/myContestDetails?contestId=${game.contestId}`,
                          );
                        }}
                        style={[
                          styles.lastGameRow,
                          {
                            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
                            borderColor: theme === false ? "#E7F4FD" : "#27292B",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.lastGameTitle,
                            { color: theme === false ? "#020B12" : "#FFFFFF" },
                          ]}
                        >
                          Last game
                        </Text>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={[
                            styles.lastGameText,
                            { color: theme === false ? "#020B12" : "#8F8F8F" },
                          ]}
                        >
                          {user.lastGame.categoryName ?? "Contest"}
                          {user.lastGame.opponentUsername
                            ? ` · @${user.lastGame.opponentUsername}`
                            : ""}
                          {user.lastGame.outcome
                            ? ` · ${user.lastGame.outcome === "won" ? "Won" : "Lost"}`
                            : ""}
                        </Text>
                      </TouchableOpacity>
                    ) : null}

                    {/* Bio */}
                    {user.bio ? (
                      <View style={[styles.bioContainer, { backgroundColor: theme === false ? "#FAFAFA" : "#27292B", borderColor: theme === false ? "#E7F4FD" : "#27292B" }]}>
                        <Text style={[styles.bioTitle, { color: theme === false ? "#020B12" : "#FFFFFF" }]}>Bio</Text>
                        <Text style={[styles.bioText, { color: theme === false ? "#020B12" : "#8F8F8F" }]}>
                          {user.bio}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </ScrollView>

              {/* Action Button */}
              {!isMe && (
                <View style={[styles.footer, { backgroundColor: theme === false ? "#FAFAFA" : "#131315" }]}>
                  <View style={styles.footerActions}>
                    {!isBlocked ? (
                      <TouchableOpacity
                        style={[styles.inviteButton, styles.messageButton]}
                        onPress={() => {
                          hideProfile();
                          Router.push(chatRoute(user.id));
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Message"
                      >
                        <Text style={styles.messageButtonText}>Message</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      style={styles.inviteButton}
                      onPress={() => {
                        hideProfile();
                        Router.push({
                          pathname: "/(tabs)/components/contest/createContest",
                          params: {
                            opponentId: user.id,
                            opponentTag: user.username,
                          },
                        });
                      }}
                    >
                      <Text style={[styles.inviteButtonText, { color: theme === false ? "#FFFFFF" : "#141414" }]}>Invite for contest</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </>
          ) : (
            <View style={styles.errorContainer}>
              <Text style={{ color: theme === false ? "#000" : "#FFF" }}>Failed to load user profile.</Text>
              <TouchableOpacity onPress={hideProfile} style={styles.closeButton}>
                <Text style={{ color: "#FFF" }}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    height: hp("75%"),
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: "hidden",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  closeButton: {
    marginTop: 20,
    padding: 10,
    backgroundColor: "#1D9BF0",
    borderRadius: 8,
  },
  headerBackground: {
    height: hp("22%"),
    width: "100%",
    position: "relative",
  },
  backgroundImage: {
    width: "100%",
    height: "100%",
  },
  backButton: {
    position: "absolute",
    top: 20,
    left: 5,
    padding: 8,
    zIndex: 10,
  },
  profileInfoContainer: {
    paddingHorizontal: 16,
    marginTop: -hp("6%"),
  },
  avatarContainer: {
    position: "relative",
    width: 104,
    height: 104,
    zIndex: 10,
  },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 60,
    borderWidth: 4,
    // borderColor: "#FFF",
  },
  statusDot: {
    position: "absolute",
    bottom: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: "#FFF",
  },
  detailsCard: {
    borderRadius: 16,
    padding: 12,
    marginTop: -20,
    paddingTop: 30,
    marginBottom: 20,
    borderWidth: 1,
    // borderColor: "#E7F4FD",
  },
  nameRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  fullName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#020B12",
  },
  username: {
    fontSize: 14,
    fontWeight: "400",
    color: "#020B12",
    marginTop: 2,
  },
  socialLinks: {
    flexDirection: "row",
    gap: 8,
  },
  socialIconContainer: {
    width: 24,
    height: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  socialIcon: {
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    paddingVertical: 10,
  },
  statBox: {
    alignItems: "flex-start",
  },
  statLabel: {
    fontSize: 10,
    fontWeight: "500",
    color: "#020B12",
    marginBottom: 4,
  },
  statValue: {
    fontSize: 10,
    fontWeight: "400",
    color: "#020B12",
  },
  bioContainer: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E7F4FD",
  },
  lastGameRow: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E7F4FD",
    marginBottom: 12,
  },
  lastGameTitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#020B12",
    marginBottom: 4,
  },
  lastGameText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#8F8F8F",
  },
  bioTitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#020B12",
    marginBottom: 8,
  },
  bioText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#8F8F8F",
    lineHeight: 20,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  footerActions: {
    flexDirection: "column",
    gap: 12,
  },
  inviteButton: {
    flex: 1,
    backgroundColor: "#1D9BF0",
    borderRadius: 30,
    height: 55,
    justifyContent: "center",
    alignItems: "center",
  },
  messageButton: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#1D9BF0",
  },
  messageButtonText: {
    color: "#1D9BF0",
    fontSize: 14,
    fontWeight: "500",
  },
  inviteButtonText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "500",
  },
});

export default UserProfileModal;
