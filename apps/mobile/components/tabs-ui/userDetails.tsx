import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Logger } from "@/services/logger";
import React from "react";
import { Image, Linking, Text, TouchableOpacity, View } from "react-native";
import CountryPicker from "react-native-country-picker-modal";
import { Router } from "@/services/router";
import SkIcon from "../../assets/icons/sk.svg";

const socials = [
  {
    id: "3",
    icon: require("../../assets/icons/instagram.png"),
    url: "https://www.instagram.com",
  },
  {
    id: "2",
    icon: require("../../assets/icons/twitter.png"),
    url: "https://www.twitter.com",
  },
  {
    id: "4",
    icon: require("../../assets/icons/tiktok.png"),
    url: "https://www.tiktok.com",
  },
  {
    id: "1",
    icon: require("../../assets/icons/youtube.png"),
    url: "https://www.youtube.com",
  },
  {
    id: "5", // Facebook
    icon: require("../../assets/icons/facebook-icon.png"),
    url: "https://www.facebook.com",
  },
];

const UserDetails = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();
  const openSocialLink = (social: any) => {
    let link = "";

    Logger.info(link);
    switch (social.id) {
      case "1":
        link = user?.socials?.youtube ?? "";
        break;
      case "2":
        link = user?.socials?.twitter ?? "";
        break;
      case "3":
        link = user?.socials?.instagram ?? "";
        break;
      case "4":
        link = user?.socials?.tikTok ?? "";
        break;
      case "5":
        link = "https://facebook.com";
        break;
    }

    link = link.toLowerCase();

    link &&
      Linking.canOpenURL(link).then((supported) => {
        if (supported) {
          Linking.openURL(link);
        } else {
          Logger.error("Failed to open link:", link);
        }
      });
  };

  const hasSocialLink = (social: any) => {
    let link = "";

    switch (social.id) {
      case "1":
        link = user?.socials?.youtube ?? "";
        break;
      case "2":
        link = user?.socials?.twitter ?? "";
        break;
      case "3":
        link = user?.socials?.instagram ?? "";
        break;
      case "4":
        link = user?.socials?.tikTok ?? "";
        break;
      case "5":
        link = "https://facebook.com"; // Always show for now as requested
        break;
    }

    return link.length > 0;
  };

  return (
    <View
      style={{
        borderWidth: 1,
        paddingHorizontal: 8,
        paddingVertical: 16,
        borderRadius: 10,
        marginBottom: 12,
        backgroundColor: theme == false ? "#FFFFFF" : "#1D1F20",
        borderColor: theme == false ? "#E7F4FD" : "#27292B",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          marginBottom: 4,
          position: "relative",
        }}
      >
        <CountryPicker withFlag countryCode="NG" />

        <View
          style={{
            position: "absolute",
            width: 50,
            height: 30,
            zIndex: 100,
          }}
        />
      </View>

      <View style={{ marginBottom: 12 }}>
        <Text
          style={{
            fontWeight: "600",
            textAlign: "center",
            textTransform: "capitalize",
            color: theme == false ? "#000" : "#fff",
          }}
        >
          {user?.firstname} {user?.lastname}
        </Text>
        <Text
          style={{
            fontSize: 12,
            textAlign: "center",
            color: theme == false ? "#000" : "#fff",
          }}
        >
          @{user?.username}
        </Text>

        {/* View Rewards Banner */}
        <View style={{ alignItems: 'center', marginTop: 12 }}>
           <View style={{ 
             flexDirection: 'row', 
             alignItems: 'center', 
             backgroundColor: '#FFFAE5',
             borderWidth: 1,
             borderColor: '#FFDA44',
             borderRadius: 4,
             paddingVertical: 6,
             paddingHorizontal: 12,
             justifyContent: 'space-between',
             gap: 6
           }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <SkIcon width={24} height={24} />
                <Text style={{ fontSize: 10, fontWeight: '400', color: '#000' }}>
                  {user?.coinBalance ?? 0}
                </Text>
              </View>

              <TouchableOpacity 
                onPress={() => Router.push("/(tabs)/components/rewards")}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  elevation: 1,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.1,
                  shadowRadius: 1,
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '400', color: '#000' }}>
                  View Rewards
                </Text>
              </TouchableOpacity>
           </View>
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between", // Spread out 4 items
          marginVertical: 12,
          paddingHorizontal: 4, 
        }}
      >
        {/* Disputes */}
        <View
          style={{
            alignItems: "center",
            justifyContent: "space-between",
            rowGap: 8,
            flex: 1, 
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "500",
              color: theme == false ? "#020B12" : "#fff",
              textAlign: "center",
            }}
          >
            No. of dispute
          </Text>
          <Text
            style={{
              fontSize: 10,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            {user?._count?.disputes ?? 0}
          </Text>
        </View>

        {/* Contests */}
        <View
          style={{
            alignItems: "center",
            justifyContent: "space-between",
            rowGap: 8,
            flex: 1,
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "500",
              color: theme == false ? "#020B12" : "#fff",
              textAlign: "center",
            }}
          >
            No. of Contest
          </Text>
          <Text
            style={{
              fontSize: 10,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            {user?._count?.contests ?? 0}
          </Text>
        </View>

        {/* Wins */}
        <View
          style={{
            alignItems: "center",
            justifyContent: "space-between",
            rowGap: 8,
            flex: 1,
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "500",
              color: theme == false ? "#020B12" : "#fff",
              textAlign: "center",
            }}
          >
            No. of Wins
          </Text>
          <Text
            style={{
              fontSize: 10,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            {user?.wins ?? 0}
          </Text>
        </View>

        {/* Losses */}
        <View
          style={{
            alignItems: "center",
            justifyContent: "space-between",
            rowGap: 8,
            flex: 1,
          }}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: "500",
              color: theme == false ? "#020B12" : "#fff",
              textAlign: "center",
            }}
          >
            No of losses
          </Text>
          <Text
            style={{
              fontSize: 10,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            {user?.losses ?? 0}
          </Text>
        </View>
      </View>

      <View
        style={{
          borderRadius: 10,
          padding: 16,
          borderWidth: 1,
          borderColor: theme == false ? "#E7F4FD" : "#313335",
          backgroundColor: theme == false ? "#FAFAFA" : "#27292B",
        }}
      >
        <Text
          style={{
            marginBottom: 8,
            fontWeight: "500",
            textAlign: "center",
            color: theme == false ? "#000" : "#fff",
          }}
        >
          Bio
        </Text>
        <Text
          style={{
            color: "#8F8F8F",
            fontSize: 12,
            textAlign: "center",
            lineHeight: 15,
          }}
        >
          {user?.bio ?? "- - - "}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          marginVertical: 12,
        }}
      >
        {socials
          .filter((item) => hasSocialLink(item))
          .map((item, index) => (
            <TouchableOpacity key={index} onPress={() => openSocialLink(item)}>
              <Image
                source={item.icon}
                style={{ width: 20, height: 15, marginHorizontal: 3 }}
              />
            </TouchableOpacity>
          ))}
      </View>
    </View>
  );
};

export default UserDetails;
