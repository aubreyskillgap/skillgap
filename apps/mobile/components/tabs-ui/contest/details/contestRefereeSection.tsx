import React from "react";
import { View, Text } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IContest } from "@/services/contest";
import { AntDesign } from "@expo/vector-icons";

interface ContestRefereeSectionProps {
  contest: IContest;
  theme: boolean | null;
}

export const ContestRefereeSection: React.FC<ContestRefereeSectionProps> = ({
  contest,
  theme,
}) => {
  if (!contest.referee && !contest.pendingRefereeEmail) return null;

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
        Referee
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <NetworkImage
            loadingUri={require("@/assets/images/profile-img.png")}
            uri={Media.GetProfileImageUris(contest.referee?.image).small}
            style={{ width: 40, height: 40, borderRadius: 20, marginRight: 12 }}
          />
          <View>
            <Text
              style={{
                color: theme === false ? "#020B12" : "#ffffff",
                fontSize: 15,
                fontWeight: "600",
              }}
            >
              {contest.referee
                ? `@${contest.referee.username}`
                : contest.pendingRefereeEmail}
            </Text>
            <Text style={{ color: "#8F8F8F", fontSize: 12 }}>
              {contest.referee ? "Official Referee" : "Invited via Email"}
            </Text>
          </View>
        </View>

        <View
          style={{
            backgroundColor:
              contest.refereeStatus === "accepted"
                ? "#DCFCE7"
                : "#FFF7ED",
            paddingHorizontal: 8,
            paddingVertical: 2,
            borderRadius: 4,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          {contest.refereeStatus === 'pending' && (
            <AntDesign
              name="clock-circle"
              size={10}
              color="#EA580C"
              style={{ marginRight: 4 }}
            />
          )}
          <Text
            style={{
              color:
                contest.refereeStatus === "accepted" ? "#166534" : "#EA580C",
              fontSize: 10,
              fontWeight: "600",
              textTransform: "capitalize",
            }}
          >
            {contest.refereeStatus || "Pending"}
          </Text>
        </View>
      </View>
    </View>
  );
};
