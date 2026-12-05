import React from "react";
import { View, Text, Image } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { formatNaira } from "@/utitlity/currency";
import { IContest } from "@/services/contest";
import { TeamAvatarCluster } from "./TeamAvatarCluster";

interface ContestMatchCardMultiProps {
  contest: IContest;
  theme: boolean | null;
  user: any;
}

export const ContestMatchCardMulti: React.FC<ContestMatchCardMultiProps> = ({
  contest,
  theme,
  user,
}) => {
  const participants = contest.participants || [];
  const displayParticipants = participants.slice(0, 3);
  const remainingCount = Math.max(0, participants.length - 3);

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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: contest.isOnline ? "#E2FEE6" : "#FFEEEB",
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: "600",
                color: contest.isOnline ? "#2A9D0D" : "#FB5631",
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
        <View
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 15,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 125,
            borderWidth: (contest.settled && contest.winnerId === contest.hostId) ? 2 : 0,
            borderColor: "#FDC602",
          }}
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
            <NetworkImage
              loadingUri={require("@/assets/images/profile-img.png")}
              uri={Media.GetProfileImageUris(contest.host.image).original}
              style={{ width: 50, height: 50, borderRadius: 25 }}
            />
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: "#1D9BF0",
              fontSize: 14,
              fontWeight: "600",
              maxWidth: 90,
              textAlign: "center",
            }}
          >
            @{contest.host.username}
          </Text>
          <Text style={{ fontSize: 10, color: "#8F8F8F" }}>Host</Text>
        </View>

        <View style={{ alignItems: "center" }}>
          {contest.settled && contest.winnerId && contest.winnerId !== contest.hostId ? (
            <View style={{ alignItems: "center" }}>
              <View style={{ 
                backgroundColor: "#FDC602", 
                paddingHorizontal: 6, 
                paddingVertical: 2, 
                borderRadius: 4,
                marginBottom: 4
              }}>
                <Text style={{ fontSize: 8, fontWeight: "bold", color: "#000" }}>WINNER</Text>
              </View>
              <TeamAvatarCluster 
                participants={participants} 
                theme={theme} 
                size={50} 
              />
            </View>
          ) : (
            <>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#1D9BF0", marginBottom: 5 }}>VS</Text>
              <TeamAvatarCluster 
                participants={participants} 
                theme={theme} 
                size={50} 
              />
            </>
          )}
        </View>

        {/* Stake Info */}
        <View
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 15,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 125,
          }}
        >
          <View
            style={{
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 6,
              alignItems: "center"
            }}
          >
            <Text style={{ fontSize: 10, color: "#1D9BF0", fontWeight: "700" }}>STAKE</Text>
            <Text
              style={{
                color: theme === false ? "#000" : "#ffffff",
                fontSize: 14,
                fontWeight: "700",
              }}
            >
              {formatNaira(contest.stake)}
            </Text>
          </View>
          <View style={{ marginTop: 8, alignItems: "center" }}>
            <Text style={{ fontSize: 10, color: "#8F8F8F" }}>Total Pool</Text>
            <Text style={{ fontSize: 12, color: "#1D9BF0", fontWeight: "700" }}>
              {formatNaira(contest.escrowTotal || (contest.stake * (participants.length || 1)))}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};
