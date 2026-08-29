import React from "react";
import { View, Text, Image } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { formatNaira } from "@/utitlity/currency";
import { IContest } from "@/services/contest";
import { TeamAvatarCluster } from "./TeamAvatarCluster";

interface ContestMatchCardTeamProps {
  contest: IContest;
  theme: boolean | null;
  user: any;
}

export const ContestMatchCardTeam: React.FC<ContestMatchCardTeamProps> = ({
  contest,
  theme,
  user,
}) => {
  const teamA = contest.teams?.[0];
  const teamB = contest.teams?.[1];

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
        {/* Team A */}
        <View
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 15,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 140,
            borderWidth: (contest.settled && contest.winnerTeamId === teamA?.id) ? 2 : 0,
            borderColor: "#FDC602",
          }}
        >
          {contest.settled && contest.winnerTeamId === teamA?.id && (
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
          <View style={{ marginBottom: 10 }}>
            <TeamAvatarCluster
              participants={teamA?.participants}
              theme={theme}
              size={60}
            />
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: "#1D9BF0",
              fontSize: 14,
              fontWeight: "600",
              maxWidth: 110,
              textAlign: "center",
            }}
          >
            {teamA?.teamName || "Team A"}
          </Text>
          <View
            style={{
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
              paddingHorizontal: 12,
              paddingVertical: 4,
              marginTop: 4,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                color: theme === false ? "#1D9BF0" : "#ffffff",
                fontSize: 12,
                fontWeight: "500",
              }}
            >
              {teamA?.participants?.length || 0} Members
            </Text>
          </View>
        </View>

        <View style={{ alignItems: "center" }}>
          <Image source={require("@/assets/images/vs.png")} />
          {contest.escrowTotal && (
            <View
              style={{
                marginTop: 8,
                backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
                paddingHorizontal: 10,
                paddingVertical: 2,
                borderRadius: 4,
              }}
            >
              <Text style={{ fontSize: 10, color: "#1D9BF0", fontWeight: "700", textAlign: "center" }}>
                POOL
              </Text>
              <Text style={{ fontSize: 12, color: theme === false ? "#000" : "#fff", fontWeight: "700" }}>
                {formatNaira(contest.escrowTotal)}
              </Text>
            </View>
          )}
        </View>

        {/* Team B */}
        <View
          style={{
            backgroundColor: theme === false ? "#FAFAFA" : "#27292B",
            paddingHorizontal: 15,
            paddingVertical: 15,
            borderRadius: 10,
            alignItems: "center",
            width: 140,
            borderWidth: (contest.settled && contest.winnerTeamId === teamB?.id) ? 2 : 0,
            borderColor: "#FDC602",
          }}
        >
          {contest.settled && contest.winnerTeamId === teamB?.id && (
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
          <View style={{ marginBottom: 10 }}>
            <TeamAvatarCluster
              participants={teamB?.participants}
              theme={theme}
              size={60}
            />
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: "#1D9BF0",
              fontSize: 14,
              fontWeight: "600",
              maxWidth: 110,
              textAlign: "center",
            }}
          >
            {teamB?.teamName || "Team B"}
          </Text>
          <View
            style={{
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
              paddingHorizontal: 12,
              paddingVertical: 4,
              marginTop: 4,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                color: theme === false ? "#1D9BF0" : "#ffffff",
                fontSize: 12,
                fontWeight: "500",
              }}
            >
              {teamB?.participants?.length || 0} Members
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};
