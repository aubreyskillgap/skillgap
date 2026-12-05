import { useTheme } from "@/hooks/useThemeContext";
import { IContest } from "@/services/contest";
import { Media } from "@/services/media";
import { Router } from "@/services/router";
import React, { useEffect } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { heightPercentageToDP as hp } from "react-native-responsive-screen";
import NetworkImage from "../networkImage";
import SplashScreen from "@/app/(tabs)/splashScreen";

interface SuccessfullyCreatedContestProps {
  contest: IContest;
  onRoute: () => void;
}

const SuccessfullyCreatedContest: React.FC<SuccessfullyCreatedContestProps> = ({
  contest,
  onRoute,
}) => {
  const { theme } = useTheme();

  return contest === null ? (
    <SplashScreen />
  ) : (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
        backgroundColor: theme === false ? "#ffffff" : "#000000",
      }}
    >
      <View
        style={{
          marginRight: "auto",
          marginLeft: "auto",
          borderRadius: 12,
          paddingHorizontal: 24,
          paddingVertical: 40,
          width: "100%",
          alignItems: "center",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
          elevation: 6,
          backgroundColor: theme === false ? "#ffffff" : "#000000",
        }}
      >
        <View style={{ flexDirection: "row", marginBottom: 20 }}>
          <NetworkImage
            uri={Media.GetProfileImageUris(contest.host.image).small}
            loadingUri={require("../../../assets/images/profile-img.png")}
            style={{
              width: 50,
              height: 50,
              borderRadius: 100,
            }}
          />
          {contest.isOpen ? (
            <NetworkImage
              uri={""}
              loadingUri={require("../../../assets/images/unknownAvatar.png")}
              style={{
                width: 50,
                height: 50,
                position: "relative",
                right: 10,
                borderRadius: 100,
              }}
            />
          ) : contest.isGroup ? (
            <NetworkImage
              uri={''}
              loadingUri={require("../../../assets/images/groupAvatar.png")}
              style={{
                width: 50,
                height: 50,
                position: "relative",
                right: 10,
                borderRadius: 100,
              }}
            />
          ) : (
            <NetworkImage
              uri={Media.GetProfileImageUris(contest.opponent?.image).small}
              loadingUri={require("../../../assets/images/profile-img.png")}
              style={{
                width: 50,
                height: 50,
                position: "relative",
                right: 10,
                borderRadius: 100,
              }}
            />
          )}
        </View>
        <Text
          style={{
            color: theme === false ? "#000000" : "#ffffff",
            fontSize: 20,
            fontWeight: "bold",
            marginBottom: 8,
          }}
        >
          It’s about to get real
        </Text>

        <Text
          style={{
            color: "#9ca3af",
            fontSize: 14,
            textAlign: "center",
            marginBottom: 24,
          }}
        >
          {contest.isOpen
            ? "Your open contest has been created, you will be notified once an opponent joins."
            : contest.isGroup
            ? "Your contest request has been sent to all participants successfully. You will be notified as they respond."
            : <Text style={{textAlign: "center"}}>Your contest request has been sent to @<Text style={{ fontWeight: "700", fontSize: 15, color: theme === false ? "#000000" : "#ffffff" }}>{contest.opponent?.username}</Text> successfully. You will be notified once they give a response</Text>}
        </Text>

        <TouchableOpacity
          onPress={onRoute}
          style={{
            width: "100%",
            height: hp("7.5%"),
            borderRadius: 100,
            padding: 10,
            backgroundColor: "#1D9BF0",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            alignSelf: "center",
          }}
        >
          <Text
            style={{
              color: "#ffffff",
              fontSize: 14,
              fontWeight: "500",
            }}
          >
            My contests
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default SuccessfullyCreatedContest;
