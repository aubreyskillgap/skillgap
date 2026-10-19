import { useTheme } from "@/hooks/useThemeContext";
import { IDirectoryUser } from "@/services/user";
import React, { useCallback, useEffect } from "react";
import { ScrollView, Text, View, TouchableOpacity } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { YouTubeSkeletonCard } from "@/components/tabs-ui/skelentonLoader";
import { useDirectory } from "@/hooks/api/queries/useDirectory";
import { useProfileModalStore } from "@/services/profileModalStore";
import { Router } from "@/services/router";
import { useFocusEffect } from "@react-navigation/native";

interface LeaderBoardProps {
  refreshing: boolean;
}

const CAROUSEL_LIMIT = 10;
// Mirrors the directory query's staleTime. The focus refetch exists only to
// refresh presence, but `refetch()` on an infinite query re-fetches EVERY
// loaded page; doing that on every focus drained the directory route's
// 30 req/min budget after the user browsed the full-screen list, so the next
// refetch 429'd. Only pay for it when the cached data is actually stale.
const DIRECTORY_STALE_MS = 1000 * 60;

const LeaderBoard: React.FC<LeaderBoardProps> = ({ refreshing }) => {
  const { theme } = useTheme();
  const { players, dataUpdatedAt, isLoading, refetch } = useDirectory();
  // Server caps the directory ordering; the carousel only ever shows the
  // first 10 rows of page 1 in server order (no client re-sort/merge — D-05).
  const data = players.slice(0, CAROUSEL_LIMIT);

  useEffect(() => {
    if (refreshing) {
      refetch();
    }
  }, [refreshing, refetch]);

  // Re-read isOnline when the home screen regains focus — the separate
  // usePresence live subscription was dropped, so a focus refresh keeps the
  // dot from going permanently stale (review L4). `useDirectory()` is
  // parameterless by design, so this uses a useFocusEffect refetch rather
  // than the `enabled: isFocused` form (review cycle-6 LOW).
  useFocusEffect(
    useCallback(() => {
      if (Date.now() - dataUpdatedAt >= DIRECTORY_STALE_MS) {
        refetch();
      }
    }, [dataUpdatedAt, refetch]),
  );

  // Cached players stay on screen through a failed background refetch: an
  // empty carousel must mean "the directory has no players", not "a refresh
  // failed". A first-page failure still degrades to the same muted copy
  // because there is no data to show (recovery via the home RefreshControl).
  const showEmpty = !isLoading && data.length === 0;

  return (
    <View style={{ marginTop: 20, marginBottom: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text
          style={{
            fontWeight: "600",
            fontSize: 20,
            color: theme === false ? "#020B12" : "#ffffff",
          }}
        >
          Players
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => Router.push("/(tabs)/mainApp/players")}
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingVertical: 12,
          }}
        >
          <Text style={{ color: "#1D9BF0", fontSize: 12, fontWeight: "600" }}>
            See all players
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {isLoading ? (
          <View style={{ flexDirection: "row", gap: 12, paddingTop: 16 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <YouTubeSkeletonCard
                key={`lb-skel-${i}`}
                dark={theme !== false}
                width={70}
                height={70}
                radius={35}
              />
            ))}
          </View>
        ) : showEmpty ? (
          <View style={{ paddingTop: 16, paddingBottom: 8 }}>
            <Text style={{ color: "#8F8F8F", fontSize: 14, fontWeight: "400" }}>
              No players to show yet
            </Text>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 16, paddingTop: 16 }}>
            {data.map((user: IDirectoryUser) => (
              <TouchableOpacity
                key={user.id}
                style={{ alignItems: "center", width: 85 }}
                onPress={() => useProfileModalStore.getState().showProfile(user.id)}
              >
                <View
                  style={{
                    position: "relative",
                    width: 75,
                    height: 75,
                    borderRadius: 40,
                    backgroundColor: theme === false ? "#EBF2FF" : "#1D1F20",
                    justifyContent: "center",
                    alignItems: "center",
                    padding: 4,
                  }}
                >
                  <NetworkImage
                    uri={Media.GetProfileImageUris(user.image).small}
                    loadingUri={require("../../assets/images/profile-img.png")}
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 34,
                    }}
                  />
                  {/* Presence dot — only isOnline === true is green. */}
                  <View
                    accessibilityLabel={user.isOnline ? "Online" : "Offline"}
                    style={{
                      position: "absolute",
                      bottom: 4,
                      right: 4,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: user.isOnline ? "#22C55E" : "#94A3B8",
                      borderWidth: 3,
                      borderColor: theme === false ? "#EBF2FF" : "#1D1F20",
                    }}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={{
                    marginTop: 12,
                    fontSize: 14,
                    color: theme === false ? "#020B12" : "#ffffff",
                    fontWeight: "600",
                  }}
                >
                  @{user.username}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export default LeaderBoard;
