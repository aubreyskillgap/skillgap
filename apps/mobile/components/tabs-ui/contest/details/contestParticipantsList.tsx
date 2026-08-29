import React from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import { AntDesign } from "@expo/vector-icons";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IContest } from "@/services/contest";
import { useProfileModalStore } from "@/services/profileModalStore";

interface ContestParticipantsListProps {
  contest: IContest;
  theme: boolean | null;
}

import { TeamParticipantsView } from "./TeamParticipantsView";

export const ContestParticipantsList: React.FC<ContestParticipantsListProps> = ({
  contest,
  theme,
}) => {
  if (!contest.isGroup) return null;

  if (contest.isTeamBased) {
    return (
      <View
        style={{
          backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
          width: "90%",
          borderRadius: 12,
          marginLeft: "auto",
          marginRight: "auto",
          padding: 10,
          borderWidth: 1,
          borderColor: theme === false ? "#E7F4FD" : "#27292B",
          marginBottom: 10,
          marginTop: 10,
        }}
      >
        <Text
          style={{
            color: theme === false ? "#020B12" : "#ffffff",
            fontSize: 18,
            fontWeight: "600",
            marginBottom: 10,
          }}
        >
          Teams
        </Text>
        <TeamParticipantsView contest={contest} theme={theme} />
      </View>
    );
  }

  if (!contest.participants) return null;

  return (
    <View
      style={{
        backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
        width: "90%",
        borderRadius: 12,
        marginLeft: "auto",
        marginRight: "auto",
        padding: 10,
        borderWidth: 1,
        borderColor: theme === false ? "#E7F4FD" : "#27292B",
        marginBottom: 10,
        marginTop: 10,
      }}
    >
      <Text
        style={{
          color: theme === false ? "#020B12" : "#ffffff",
          fontSize: 18,
          fontWeight: "600",
          marginBottom: 10,
        }}
      >
        Participants
      </Text>
      <View style={{ gap: 8 }}>
        {contest.participants.map((participant) => {
          const isHost = participant.userId === contest.hostId;
          return (
            <TouchableOpacity
              key={participant.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingVertical: 4,
              }}
              onPress={() => useProfileModalStore.getState().showProfile(participant.userId)}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <NetworkImage
                  loadingUri={require("@/assets/images/profile-img.png")}
                  uri={Media.GetProfileImageUris(participant.user?.image).small}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    marginRight: 8,
                  }}
                />
                <Text
                  style={{
                    color: theme === false ? "#020B12" : "#ffffff",
                    fontSize: 14,
                  }}
                >
                  @{participant.user?.username}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: isHost
                    ? "#E7F4FD"
                    : participant.status === "accepted"
                    ? "#DCFCE7"
                    : "#FFF7ED",
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: 4,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                {isHost ? (
                  <Image
                    source={require("@/assets/icons/crown.png")}
                    style={{
                      width: 12,
                      height: 12,
                      marginRight: 4,
                    }}
                  />
                ) : participant.status === "pending" ? (
                  <AntDesign
                    name="clock-circle"
                    size={10}
                    color="#EA580C"
                    style={{ marginRight: 4 }}
                  />
                ) : null}
                <Text
                  style={{
                    color: isHost
                      ? "#1D9BF0"
                      : participant.status === "accepted"
                      ? "#166534"
                      : "#EA580C",
                    fontSize: 10,
                    fontWeight: "600",
                    textTransform: "capitalize",
                  }}
                >
                  {isHost ? "Host" : participant.status}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};
