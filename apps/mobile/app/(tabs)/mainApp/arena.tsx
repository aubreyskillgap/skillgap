import PageContainer from "@/components/Containers";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Contest, IContest, IContestCategory } from "@/services/contest";
import { formatNumber } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import { User } from "@/services/user";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { XMarkIcon } from "react-native-heroicons/outline";
import {
  heightPercentageToDP as hp,
  widthPercentageToDP as wp,
} from "react-native-responsive-screen";
// import { Nodata } from ".";
import Categories from "@/components/tabs-ui/categories";
import { ContestListItem } from "@/components/tabs-ui/contest/contestListItem";
import NetworkImage from "@/components/tabs-ui/networkImage";
import {
  YouTubeSkeletonCard,
  YouTubeSkeletonList,
  ContestListItemSkeleton,
} from "@/components/tabs-ui/skelentonLoader";
import { Nodata } from "@/components/tabs-ui/nodata";
import { usePresence } from "@/hooks/usePresence";
import { useHighestStakeContests } from "@/hooks/api/queries/useHighestStakeContests";
import { useArenaContests } from "@/hooks/api/queries/useArenaContests";

const PAGE_SIZE = 20; // align with your backend page size

const Arena = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();

  const [showCategories, setShowCategories] = useState(false);
  const [id, setId] = useState<string | null>(null);

  const {
    data: highestContests = [],
    isLoading: loadingHighest,
    refetch: refetchHighest,
  } = useHighestStakeContests(id);

  const {
    contests,
    isLoading: loadingMain,
    isFetchingNextPage,
    refetch: refetchMain,
    fetchNextPage,
    hasNextPage,
    isRefetching: isRefetchingMain,
  } = useArenaContests(id);

  const hostIds = React.useMemo(() => {
    const ids = new Set<string>();
    contests.forEach((c) => c.hostId && ids.add(c.hostId));
    highestContests.forEach((c) => c.hostId && ids.add(c.hostId));
    return Array.from(ids);
  }, [contests, highestContests]);

  const onlineStatuses = usePresence(hostIds);

  const { categoryId, categoryName } = useLocalSearchParams();
  const [displayedCategory, setDisplayedCategory] = useState("");

  useFocusEffect(
    useCallback(() => {
      Router.clearHistory("/(tabs)/mainApp/arena");
    }, [])
  );

  // INIT & param updates
  useEffect(() => {
    // We still keep category updates here, but history is handled by useFocusEffect
    if (categoryId) setId(categoryId as string);
    if (categoryName && typeof categoryName === "string") {
      setDisplayedCategory(categoryName ?? "Categories");
    }
  }, [categoryId, categoryName]);

  const onRefresh = async () => {
    await User.Load();
    await Promise.all([refetchMain(), refetchHighest()]);
  };

  const refreshing = isRefetchingMain;


  const onCategorySelected = (categories: IContestCategory[]) => {
    setShowCategories(false);
    if (categories && categories.length) {
      const category = categories[categories.length - 1];
      setId(category?.id ?? null);
      setDisplayedCategory(category?.name ?? "");
    }
  };

  const highestStakeContest = ({ item }: { item: IContest }) => {
    const isOnline = onlineStatuses[item.hostId];
    
    return (
      <TouchableOpacity
        style={{
          backgroundColor: theme === false ? "#ffffff" : "#27292B",
          marginRight: 4,
          padding: 8,
          width: 200,
          borderRadius: 12,
        }}
        onPress={() => {
          Router.push(
            `/(tabs)/components/contest/myContestDetails?contestId=${item.id}`
          );
        }}
      >
        <View style={{ position: "relative", elevation: 3 }}>
          <NetworkImage
            loadingUri={require("../../../assets/images/icon.png")}
            uri={Media.GetCategoryImageUris(item.category?.image).original}
            style={{
              width: "100%",
              height: 220,
              borderRadius: 12,
            }}
          />
          {/* Challenge Type Badge Overlay */}
          <View
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 6,
              backgroundColor: item.isTeamBased 
                ? "#FFF7ED" 
                : item.isGroup 
                  ? "#F5F3FF" 
                  : "#EFF6FF",
              borderWidth: 1,
              borderColor: item.isTeamBased 
                ? "#F97316" 
                : item.isGroup 
                  ? "#8B5CF6" 
                  : "#3B82F6",
            }}
          >
            <Text
              style={{
                fontSize: 9,
                fontWeight: "700",
                color: item.isTeamBased 
                  ? "#F97316" 
                  : item.isGroup 
                    ? "#8B5CF6" 
                    : "#3B82F6",
              }}
            >
              {item.isTeamBased ? "TEAM" : item.isGroup ? "GROUP" : "1V1"}
            </Text>
          </View>
        </View>

        <Text
          numberOfLines={1}
          style={{
            fontSize: 16,
            fontWeight: "700",
            marginTop: 8,
            color: theme === false ? "#000000" : "#ffffff",
          }}
        >
          {item.category?.name}
        </Text>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 10,
          }}
        >
          {/* Left Side: Avatar + Names */}
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, gap: 8 }}>
            <View style={{ position: "relative" }}>
              <NetworkImage
                uri={Media.GetProfileImageUris(item.host.image).small}
                loadingUri={require("../../../assets/images/profile-img.png")}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                }}
              />
              <View 
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: isOnline ? '#10B981' : '#9CA3AF',
                  borderWidth: 1.5,
                  borderColor: theme === false ? "#ffffff" : "#27292B",
                }}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 13,
                  color: theme === false ? "#000000" : "#ffffff",
                  fontWeight: "600",
                }}
              >
                @{item.host.username}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: "#8F8F8F",
                  fontWeight: "500",
                  fontSize: 11,
                }}
              >
                Stake: {formatNaira(item.stake)}
              </Text>
            </View>
          </View>

          {/* Right Side: Status Badge */}
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: isOnline ? "#10B981" : theme === false ? "#E5E7EB" : "#3F3F3F",
              backgroundColor: isOnline 
                ? (theme === false ? "#ECFDF5" : "rgba(16, 185, 129, 0.1)") 
                : "transparent",
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: "600",
                color: isOnline ? "#10B981" : "#9CA3AF",
              }}
            >
              {isOnline ? "Online" : "Offline"}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderContestListItem = ({ item }: { item: IContest }) => (
    <ContestListItem
      contest={item}
      isHostOnline={onlineStatuses[item.hostId]}
      isCard={true}
    />
  );

  const dark = theme !== false;

  const renderHeader = () => (
    <View>

      {/* Highest Stake section: show heading if loading OR has data */}
      {(loadingHighest || highestContests.length > 0) && (
        <View>
          <Text
            style={{
              width: 171,
              height: 24,
              fontFamily: "General Sans Variable",
              fontStyle: "normal",
              fontWeight: "700",
              fontSize: 16,
              lineHeight: 24,
              letterSpacing: -0.16,
              color: theme == false ? "#020B12" : "#ffffff",
              paddingLeft: 10,
              marginBottom: 10,
              marginTop: 15,
            }}
          >
            Highest Stake Contest
          </Text>

          <View style={{ marginLeft: 10 }}>
            {loadingHighest ? (
              <View style={{ flexDirection: "row", paddingBottom: 10, gap: 10 }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <YouTubeSkeletonCard
                    key={`hs-skel-${i}`}
                    dark={dark}
                    width={150}
                    height={200}
                    radius={5}
                    containerStyle={{ marginRight: 10 }}
                  />
                ))}
              </View>
            ) : highestContests.length > 0 ? (
              <FlatList
                horizontal
                data={highestContests}
                keyExtractor={(item) => String(item.id)}
                renderItem={highestStakeContest}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 10 }}
                keyboardShouldPersistTaps="handled"
              />
            ) : null}
          </View>
        </View>
      )}

      <View>
        <Text
          style={{
            width: 171,
            height: 24,
            fontFamily: "General Sans Variable",
            fontStyle: "normal",
            fontWeight: "700",
            fontSize: 16,
            lineHeight: 24,
            letterSpacing: -0.16,
            color: theme === false ? "#020B12" : "#ffffff",
            paddingLeft: 10,
            marginBottom: 10,
            marginTop: 15,
          }}
        >
          Available Contest
        </Text>
      </View>

      {/* Show skeleton loader in header if loading first page */}
      {loadingMain && contests.length === 0 && (
        <View style={{ marginTop: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <ContestListItemSkeleton key={`main-skel-${i}`} dark={dark} isCard={true} />
          ))}
        </View>
      )}
    </View>
  );

  return (
    <PageContainer
      paddingBottom="0"
      backgroundColor={theme == false ? "#FAFAFA" : "#141414"}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 12,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: theme == false ? "#020B12" : "#ffffff",
          }}
        >
          Arena
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 8,
        }}
      >
        <TouchableOpacity
          style={{
            backgroundColor: theme == false ? "#F2F2F7" : "#27292B",
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 12,
            paddingHorizontal: 16,
            paddingVertical: 8,
            width: wp("90%"),
            margin: "auto",
            justifyContent: "space-between",
          }}
          onPress={() => setShowCategories(!showCategories)}
        >
          <View style={{ flexDirection: "row" }}>
            <Ionicons name="filter" size={16} color="#A3A3A3" />
            <Text style={{ color: "#A3A3A3", marginLeft: 8, fontSize: 14 }}>
              {displayedCategory === "" ? "Categories" : displayedCategory}
            </Text>
          </View>
          {displayedCategory === "" ? null : (
            <TouchableOpacity
              onPress={() => {
                setId(null);
                setDisplayedCategory("");
              }}
            >
              <XMarkIcon width="30" height="20" color="#A3A3A3" />
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </View>

      <FlatList
        data={contests}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderContestListItem}
        ListHeaderComponent={renderHeader}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator size={"large"} color={"#aaa"} />
          ) : !loadingMain && contests.length === 0 ? (
            <View
              style={{
                height: hp("28%"),
                backgroundColor: theme ? "#27292B" : "#FFFFFF",
              }}
            >
              <Nodata />
            </View>
          ) : null
        }
        contentContainerStyle={{
          paddingBottom: 15,
        }}
        onEndReached={() => {
          if (hasNextPage) {
            fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
      />

      <Modal
        visible={showCategories}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCategories(false)}
      >
        <TouchableWithoutFeedback>
          <View style={{ height: "100%" }}>
            <BlurView
              intensity={80}
              tint="systemMaterialDark"
              style={{
                flex: 1,
                justifyContent: "flex-end",
              }}
            >
              <TouchableWithoutFeedback>
                <Categories
                  onSelected={onCategorySelected}
                  close={() => setShowCategories(false)}
                />
              </TouchableWithoutFeedback>
            </BlurView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </PageContainer>
  );
};

export default Arena;
