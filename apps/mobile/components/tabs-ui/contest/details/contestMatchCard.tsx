import React from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { formatNumber } from "@/services/formValidation";
import { formatNaira } from "@/utitlity/currency";
import { IContest } from "@/services/contest";
import { useProfileModalStore } from "@/services/profileModalStore";

interface ContestMatchCardProps {
  contest: IContest;
  theme: boolean | null;
  user: any;
}

export const ContestMatchCard: React.FC<ContestMatchCardProps> = ({
  contest,
  theme,
  user,
}) => {
  return (
    <View
      style={{
        backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
        width: "90%",
        marginHorizontal: "auto",
        marginTop: -45,
        position: "relative",
        paddingBottom: 10,
        zIndex: 10,
        borderWidth: 1,
        borderColor: theme === false ? "#E7F4FD" : "#27292B",
        borderTopLeftRadius: 8,
        borderTopRightRadius: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 8,
          backgroundColor: theme === false ? "#ffffff" : "#27292B",
          borderRadius: 10,
          flexWrap: "wrap",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
        <View
          style={{
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            backgroundColor:
              contest.isOnline
                ? "#E2FEE6"
                : "#FFEEEB",
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "600",
              color:
                contest.isOnline
                  ? "#2A9D0D"
                  : "#FB5631",
              textTransform: "capitalize",
            }}
          >
            {contest.isOnline ? "Online" : "Offline"}
          </Text>
        </View>

        </View>

        <Text
          numberOfLines={1}
          style={{
            fontSize: 16,
            color: "#1D9BF0",
            fontWeight: "700",
            flex: 1,
            textAlign: "center",
          }}
        >
          {contest.category?.name || "Uncategorized"}
        </Text>

        <View
          style={{
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            backgroundColor:
              contest.state === "active"
                ? "#DCFCE7"
                : contest.state === "pending"
                ? "#FFF7ED"
                : contest.state === "disputed"
                ? "#FEE2E2"
                : theme === false ? "#F3F4F6" : "#27292B",
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "600",
              color:
                contest.state === "active"
                  ? "#166534"
                  : contest.state === "pending"
                  ? "#EA580C"
                  : contest.state === "disputed"
                  ? "#991B1B"
                  : "#6B7280",
              textTransform: "capitalize",
            }}
          >
            {contest.state}
          </Text>
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-evenly",
          alignItems: "center",
          backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
          paddingVertical: 16,
          borderRadius: 12,
        }}
      >
        {/* Host */}
        <TouchableOpacity
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 20,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 125,
            borderWidth: (contest.settled && contest.winnerId === contest.hostId) ? 2 : 0,
            borderColor: "#FDC602",
          }}
          onPress={() => useProfileModalStore.getState().showProfile(contest.hostId)}
        >
          {contest.settled && contest.winnerId === contest.hostId && (
            <View style={{
              position: "absolute",
              top: -10,
              backgroundColor: "#FDC602",
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 4,
              zIndex: 20,
            }}>
              <Text style={{ fontSize: 10, fontWeight: "bold", color: "#000" }}>WINNER</Text>
            </View>
          )}
          <View style={{ padding: 8, borderRadius: 9999 }}>
            <View
              style={{
                alignItems: "center",
                borderWidth: contest.hostId === user?.id ? 0 : 2,
                borderColor: "#EBF2FF",
                borderRadius: 100,
              }}
            >
              <NetworkImage
                loadingUri={require("@/assets/images/profile-img.png")}
                uri={Media.GetProfileImageUris(contest.host.image).original}
                style={{ width: 50, height: 50, borderRadius: 9999 }}
              />
            </View>
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: "#1D9BF0",
              fontSize: 16,
              fontWeight: "600",
              maxWidth: 90,
            }}
          >
            @{contest.host.username}
          </Text>
          <View
            style={{
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
              paddingHorizontal: 16,
              paddingVertical: 4,
              marginTop: 4,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                color: theme === false ? "#1D9BF0" : "#ffffff",
                fontSize: 14,
                fontWeight: "500",
              }}
            >
              {formatNaira(contest.stake)}
            </Text>
          </View>
        </TouchableOpacity>

        <Image
          source={require("@/assets/images/vs.png")}
          style={{ position: "relative" }}
        />

        {/* Opponent */}
        <TouchableOpacity
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 20,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 125,
            borderWidth: (contest.settled && contest.winnerId === contest.opponent?.id) ? 2 : 0,
            borderColor: "#FDC602",
          }}
          disabled={!contest.opponent}
          onPress={() => contest.opponent && useProfileModalStore.getState().showProfile(contest.opponent.id)}
        >
          {contest.settled && contest.winnerId === contest.opponent?.id && (
            <View style={{
              position: "absolute",
              top: -10,
              backgroundColor: "#FDC602",
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 4,
              zIndex: 20,
            }}>
              <Text style={{ fontSize: 10, fontWeight: "bold", color: "#000" }}>WINNER</Text>
            </View>
          )}
          <View style={{ padding: 8, borderRadius: 9999 }}>
            <View
              style={{
                alignItems: "center",
                borderWidth: contest.opponent?.id === user?.id ? 0 : 0,
                borderColor: "#EBF2FF",
                borderRadius: 100,
              }}
            >
              <NetworkImage
                loadingUri={
                  contest.isGroup
                    ? require("@/assets/images/groupAvatar2.png")
                    : contest.opponent === null
                    ? require("@/assets/images/unknownAvatar.png")
                    : require("@/assets/images/profile-img.png")
                }
                uri={Media.GetProfileImageUris(contest.opponent?.image).original}
                style={{ width: 50, height: 50, borderRadius: 9999 }}
              />
            </View>
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: "#1D9BF0",
              fontSize: 16,
              fontWeight: "600",
              maxWidth: 90,
            }}
          >
            {contest.isGroup
              ? "?"
              : contest.opponent
              ? `@${contest.opponent.username}`
              : "?"}
          </Text>
          <View
            style={{
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
              paddingHorizontal: 16,
              paddingVertical: 4,
              marginTop: 4,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                color: theme === false ? "#1D9BF0" : "#ffffff",
                fontSize: 14,
                fontWeight: "500",
              }}
            >
              {formatNaira(
                contest.isGroup
                  ? contest.stake * ((contest.participants?.length || 1) - 1)
                  : contest.stake
              )}
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
};
