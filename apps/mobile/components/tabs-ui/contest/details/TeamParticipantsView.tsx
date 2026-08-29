import React from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import { AntDesign } from "@expo/vector-icons";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IContest } from "@/services/contest";
import { useProfileModalStore } from "@/services/profileModalStore";

interface TeamParticipantsViewProps {
  contest: IContest;
  theme: boolean | null;
}

export const TeamParticipantsView: React.FC<TeamParticipantsViewProps> = ({
  contest,
  theme,
}) => {
  if (!contest.isTeamBased || !contest.teams) return null;

  return (
    <View style={{ gap: 16 }}>
      {contest.teams.map((team, index) => (
        <View 
          key={team.id || index}
          style={{
            backgroundColor: theme === false ? "#F9FAFB" : "#27292B",
            borderRadius: 8,
            padding: 12,
            borderWidth: 1,
            borderColor: theme === false ? "#E5E7EB" : "#374151",
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <Text style={{ color: "#1D9BF0", fontWeight: "700", fontSize: 16 }}>
              {team.teamName}
            </Text>
            <View style={{ backgroundColor: theme === false ? "#E7F4FD" : "#1D1F20", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
              <Text style={{ color: theme === false ? "#1D9BF0" : "#ffffff", fontSize: 10, fontWeight: "600" }}>
                {team.participants?.length || 0} Members
              </Text>
            </View>
          </View>

          <View style={{ gap: 10 }}>
            {team.participants?.map((participant) => {
              const isCaptain = participant.userId === team.captainId;
              const isHost = participant.userId === contest.hostId;

              return (
                <TouchableOpacity
                  key={participant.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                  onPress={() => useProfileModalStore.getState().showProfile(participant.userId)}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <NetworkImage
                      loadingUri={require("@/assets/images/profile-img.png")}
                      uri={Media.GetProfileImageUris(participant.user?.image).small}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        marginRight: 10,
                      }}
                    />
                    <View>
                      <Text
                        style={{
                          color: theme === false ? "#020B12" : "#ffffff",
                          fontSize: 14,
                          fontWeight: "500"
                        }}
                      >
                        @{participant.user?.username}
                      </Text>
                      {isCaptain && (
                        <Text style={{ color: "#F97316", fontSize: 10, fontWeight: "600" }}>
                          Captain
                        </Text>
                      )}
                    </View>
                  </View>

                  <View
                    style={{
                      backgroundColor: participant.status === "accepted" ? "#DCFCE7" : "#FFF7ED",
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 4,
                      flexDirection: "row",
                      alignItems: "center",
                    }}
                  >
                    {isHost && (
                      <Image
                        source={require("@/assets/icons/crown.png")}
                        style={{ width: 10, height: 10, marginRight: 4 }}
                      />
                    )}
                    {participant.status === "pending" && (
                      <AntDesign
                        name="clock-circle"
                        size={10}
                        color="#EA580C"
                        style={{ marginRight: 4 }}
                      />
                    )}
                    <Text
                      style={{
                        color: participant.status === "accepted" ? "#166534" : "#EA580C",
                        fontSize: 10,
                        fontWeight: "600",
                        textTransform: "capitalize",
                      }}
                    >
                      {participant.status}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
};
