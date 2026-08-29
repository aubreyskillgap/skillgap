import { useTheme } from "@/hooks/useThemeContext";
import { User, ILeaderBoardUser } from "@/services/user";
import React, { useEffect, useState } from "react";
import { ScrollView, Text, View, Image } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { YouTubeSkeletonCard } from "@/components/tabs-ui/skelentonLoader";
import { useLeaderboard } from "@/hooks/api/queries/useLeaderboard";

import { usePresence } from "@/hooks/usePresence";
import { useProfileModalStore } from "@/services/profileModalStore";
import { TouchableOpacity } from "react-native";

interface LeaderBoardProps {
  refreshing: boolean;
}

const LeaderBoard: React.FC<LeaderBoardProps> = ({ refreshing }) => {
  const { theme } = useTheme();
  const { data: leaderboardData, isLoading, refetch } = useLeaderboard();
  const data = leaderboardData || [];
  
  // Extract user IDs for presence tracking
  const userIds = data.map((user) => user.id);
  const onlineStatus = usePresence(userIds);

  useEffect(() => {
    if (refreshing) {
      refetch();
    }
  }, [refreshing, refetch]);

  const renderBadge = (index: number) => {
    const colors = ["#1D9BF0", "#FFD700", "#C0C0C0", "#CD7F32", "#A1A1AA", "#A1A1AA"];
    const bgColor = index < 6 ? colors[index] : "#A1A1AA";
    
    return (
      <View
        style={{
          position: "absolute",
          top: -12,
          left: '50%',
          transform: [{ translateX: -12 }],
          backgroundColor: bgColor,
          width: 28,
          height: 28,
          borderRadius: 50,
          justifyContent: "center",
          alignItems: "center",
          zIndex: 20,
          borderWidth: 2,
          borderColor: "#fff",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 2,
          elevation: 3,
        }}
      >
        <Text style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}>
          {index + 1}
        </Text>
      </View>
    );
  };

  return (
    <View style={{ marginTop: 20, marginBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 16 }}>
        <Text
          style={{
            fontWeight: "700",
            fontSize: 18,
            color: theme == false ? "#020B12" : "#ffffff",
          }}
        >
          Leader Board
        </Text>
        <Text style={{ color: "#8F8F8F", fontSize: 12, fontWeight: "400" }}>
          (This Week)
        </Text>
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
        ) : (
          <View style={{ flexDirection: "row", gap: 16, paddingTop: 16 }}>
            {data.map((user, index) => (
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
                    backgroundColor: theme === false ? '#EBF2FF' : '#1D1F20',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: 4
                  }}
                >
                  {renderBadge(index)}
                  <NetworkImage
                    uri={Media.GetProfileImageUris(user.image).small}
                    loadingUri={require("../../assets/images/profile-img.png")}
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 34,
                    }}
                  />
                  {/* Status dot */}
                  <View 
                    style={{
                      position: 'absolute',
                      bottom: 4,
                      right: 4,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: onlineStatus[user.id] ? '#22C55E' : '#94A3B8',
                      borderWidth: 3,
                      borderColor: theme === false ? '#EBF2FF' : '#1D1F20'
                    }}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={{
                    marginTop: 12,
                    fontSize: 14,
                    color: theme == false ? "#020B12" : "#ffffff",
                    fontWeight: "600",
                  }}
                >
                  @{user.username}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <Image source={require('../../assets/icons/sk-coin.png')} style={{width: 18, height: 18, marginRight: 4}} />
                    <Text style={{ color: "#8B8B8B", fontSize: 12, fontWeight: '500' }}>{user.wins * 100}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export default LeaderBoard;
