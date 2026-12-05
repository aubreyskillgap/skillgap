import PageContainer from "@/components/Containers";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Shimmer } from "@/components/tabs-ui/skelentonLoader";
import { queryKeys } from "@/hooks/api/keys";
import { useDirectory } from "@/hooks/api/queries/useDirectory";
import { useTheme } from "@/hooks/useThemeContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { Media } from "@/services/media";
import { useProfileModalStore } from "@/services/profileModalStore";
import { Router } from "@/services/router";
import { IDirectoryPage, IDirectoryUser } from "@/services/user";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";

/**
 * One directory row: avatar (44×44) + presence dot (14×14) + @username, with a
 * trailing Open-to-Contest pill on offline open rows. Tapping the row opens the
 * existing profile modal — no navigation (UI-SPEC B/D). The whole UI renders the
 * server-provided order verbatim; it never re-sorts or merges pages (D-05).
 */
const PlayerRow = ({
  user,
  isDark,
}: {
  user: IDirectoryUser;
  isDark: boolean;
}) => {
  const rowBg = isDark ? "#1D1F20" : "#FFFFFF";
  const showBadge = user.openToContest && !user.isOnline;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityRole="button"
      onPress={() => useProfileModalStore.getState().showProfile(user.id)}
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
          uri={Media.GetProfileImageUris(user.image).small}
          loadingUri={require("@/assets/images/profile-img.png")}
          style={{ width: 44, height: 44, borderRadius: 22 }}
        />
        <View
          accessibilityLabel={user.isOnline ? "Online" : "Offline"}
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: user.isOnline ? "#22C55E" : "#94A3B8",
            borderWidth: 2,
            borderColor: rowBg,
          }}
        />
      </View>

      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{
          flex: 1,
          marginLeft: 12,
          fontSize: 16,
          fontWeight: "600",
          color: isDark ? "#FFFFFF" : "#020B12",
        }}
      >
        @{user.username}
      </Text>

      {showBadge ? (
        <View
          accessibilityRole="text"
          style={{
            borderRadius: 100,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: "#FFDA44",
            backgroundColor: isDark ? "#2A2718" : "#FFFAE5",
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: isDark ? "#FFDA44" : "#8A6A00",
            }}
          >
            Open to Contest
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
};

const PlayerRowSkeleton = ({ dark }: { dark: boolean }) => (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 4,
    }}
  >
    <Shimmer dark={dark} style={{ width: 44, height: 44, borderRadius: 22 }} />
    <View style={{ flex: 1, marginLeft: 12, gap: 6 }}>
      <Shimmer dark={dark} style={{ width: 120, height: 16, borderRadius: 4 }} />
      <Shimmer dark={dark} style={{ width: 80, height: 12, borderRadius: 4 }} />
    </View>
  </View>
);

const Players = () => {
  const { theme } = useTheme();
  const isDark = theme !== false;
  const queryClient = useQueryClient();

  const {
    players,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    isError,
    fetchNextPage,
    refetch,
  } = useDirectory();

  const [refreshing, setRefreshing] = useState(false);

  const { onEndReached, onMomentumScrollBegin } = useInfiniteScroll(
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    // Also block while ANY fetch is in flight (not just the first load or the
    // next page): a `fetchNextPage` started during a refetch cancels the
    // refetch, overwrites refreshed pages with stale ones, and doubles the
    // request count against the directory's 30 req/min throttle.
    isFetching,
  );

  const onRefresh = () => {
    setRefreshing(true);
    // `refetch()` on an infinite query re-fetches EVERY loaded page. Pull-to-
    // refresh is supposed to show the newest first page, so trim the cache to
    // page 1 first — otherwise a user who browsed several pages issues N
    // requests per pull and can exhaust the route's 30 req/min throttle.
    queryClient.setQueryData<InfiniteData<IDirectoryPage, string | null>>(
      queryKeys.users.directory,
      (old) =>
        old && old.pages.length > 1
          ? {
              pages: old.pages.slice(0, 1),
              pageParams: old.pageParams.slice(0, 1),
            }
          : old,
    );
    Promise.resolve(refetch()).finally(() => setRefreshing(false));
  };

  const firstLoad = isLoading && players.length === 0;
  const firstError = isError && players.length === 0;
  const isEmpty = !isLoading && !isError && players.length === 0;

  const renderEmpty = () => {
    // Loading (first page) — 6 row skeletons.
    if (firstLoad) {
      return (
        <View>
          {Array.from({ length: 6 }).map((_, i) => (
            <PlayerRowSkeleton key={`player-skel-${i}`} dark={isDark} />
          ))}
        </View>
      );
    }

    // Error (first page failed) — heading + body + outline Retry.
    if (firstError) {
      return (
        <View style={{ alignItems: "center", paddingTop: 48, paddingHorizontal: 20 }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: isDark ? "#FFFFFF" : "#020B12",
              marginBottom: 8,
            }}
          >
            {"Couldn't load players"}
          </Text>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "400",
              color: "#8F8F8F",
              textAlign: "center",
              marginBottom: 24,
            }}
          >
            {"We couldn't load players. Check your connection and try again."}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => refetch()}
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
      );
    }

    // Empty (0 rows) — heading + body, no CTA.
    if (isEmpty) {
      return (
        <View style={{ alignItems: "center", paddingTop: 48, paddingHorizontal: 20 }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: isDark ? "#FFFFFF" : "#020B12",
              marginBottom: 8,
            }}
          >
            No players yet
          </Text>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "400",
              color: "#8F8F8F",
              textAlign: "center",
            }}
          >
            No players to show right now. Check back soon.
          </Text>
        </View>
      );
    }

    return null;
  };

  const renderFooter = () => {
    if (isFetchingNextPage) {
      return (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            paddingVertical: 20,
            gap: 8,
          }}
        >
          <ActivityIndicator color="#1D9BF0" />
          <Text style={{ fontSize: 12, fontWeight: "400", color: "#8F8F8F" }}>
            Loading more players...
          </Text>
        </View>
      );
    }
    if (!hasNextPage && players.length > 0) {
      return (
        <View style={{ alignItems: "center", paddingVertical: 20 }}>
          <Text style={{ fontSize: 12, fontWeight: "400", color: "#8F8F8F" }}>
            {"That's everyone for now."}
          </Text>
        </View>
      );
    }
    return null;
  };

  return (
    <PageContainer backgroundColor={isDark ? "#0A0A0A" : "#FAFAFA"}>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
        {/* Header */}
        <View style={{ paddingTop: 16 }}>
          <TouchableOpacity
            onPress={() => Router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 44,
              height: 44,
              justifyContent: "center",
              marginBottom: 20,
            }}
          >
            <ChevronLeftIcon size={24} color={isDark ? "#FFFFFF" : "#020B12"} />
          </TouchableOpacity>
          <Text
            style={{
              fontSize: 20,
              fontWeight: "600",
              color: isDark ? "#FFFFFF" : "#020B12",
            }}
          >
            Players
          </Text>
        </View>

        {/* List */}
        <FlatList
          data={players}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PlayerRow user={item} isDark={isDark} />}
          onEndReached={onEndReached}
          onMomentumScrollBegin={onMomentumScrollBegin}
          onEndReachedThreshold={0.5}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={renderFooter}
        />
      </View>
    </PageContainer>
  );
};

export default Players;
