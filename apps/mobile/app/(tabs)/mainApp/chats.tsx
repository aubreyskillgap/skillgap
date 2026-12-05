import PageContainer from "@/components/Containers";
import ConversationRow from "@/components/chat/ConversationRow";
import { Shimmer } from "@/components/tabs-ui/skelentonLoader";
import { useConversations } from "@/hooks/api/queries/useConversations";
import { useTheme } from "@/hooks/useThemeContext";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { Router } from "@/services/router";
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

const ConversationRowSkeleton = ({ dark }: { dark: boolean }) => (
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
      <Shimmer dark={dark} style={{ width: 140, height: 16, borderRadius: 4 }} />
      <Shimmer dark={dark} style={{ width: 200, height: 12, borderRadius: 4 }} />
    </View>
  </View>
);

/**
 * Full-screen Chats list (CHAT-03/D-19..D-21): rows ordered most-recent-first,
 * pull-to-refresh, live-updates from the ChatProvider socket, and the verbatim
 * empty state.
 */
const Chats = () => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  const {
    conversations,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    isError,
    fetchNextPage,
    refetch,
  } = useConversations();

  const [refreshing, setRefreshing] = useState(false);

  const { onEndReached, onMomentumScrollBegin } = useInfiniteScroll(
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  );

  const onRefresh = () => {
    setRefreshing(true);
    Promise.resolve(refetch()).finally(() => setRefreshing(false));
  };

  const firstLoad = isLoading && conversations.length === 0;
  const firstError = isError && conversations.length === 0;
  const isEmpty = !isLoading && !isError && conversations.length === 0;

  const renderEmpty = () => {
    if (firstLoad) {
      return (
        <View>
          {Array.from({ length: 6 }).map((_, i) => (
            <ConversationRowSkeleton key={`chat-skel-${i}`} dark={isDark} />
          ))}
        </View>
      );
    }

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
            {"Couldn't load conversations"}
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
            Check your connection and try again.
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
            No conversations yet
          </Text>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "400",
              color: "#8F8F8F",
              textAlign: "center",
            }}
          >
            {"Open a player's profile and tap Message to start one."}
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
        </View>
      );
    }
    return null;
  };

  return (
    <PageContainer backgroundColor={isDark ? "#0A0A0A" : "#FAFAFA"}>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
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
            Chats
          </Text>
        </View>

        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ConversationRow conversation={item} isDark={isDark} />
          )}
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

export default Chats;
