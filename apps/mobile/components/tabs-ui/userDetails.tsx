import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { Logger } from "@/services/logger";
import React from "react";
import { Image, Linking, Text, TouchableOpacity, View } from "react-native";
import CountryPicker from "react-native-country-picker-modal";
import { Router } from "@/services/router";
import { normalizeSocialUrl, type SocialType } from "@/services/social";
import SkIcon from "../../assets/icons/sk.svg";

const socials: { type: SocialType; icon: number }[] = [
  {
    type: "instagram",
    icon: require("../../assets/icons/instagram.png"),
  },
  {
    type: "twitter",
    icon: require("../../assets/icons/twitter.png"),
  },
  {
    type: "tikTok",
    icon: require("../../assets/icons/tiktok.png"),
  },
  {
    type: "youtube",
    icon: require("../../assets/icons/youtube.png"),
  },
  {
    type: "facebook",
    icon: require("../../assets/icons/facebook-icon.png"),
  },
];

const UserDetails = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();

  /**
   * A social icon is only shown/opened when the profile actually stores a value
   * for it. Normalizing through the shared helper gives handles a platform URL
   * and rejects absolute URLs that point at a foreign host.
   */
  const getSocialUrl = (social: { type: SocialType }) =>
    normalizeSocialUrl(social.type, user?.socials?.[social.type]);

  const openSocialLink = (social: { type: SocialType }) => {
    const link = getSocialUrl(social);
    if (!link) return;

    Linking.canOpenURL(link)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(link);
        }
        Logger.error("Failed to open link:", link);
      })
      .catch((error) => {
        Logger.error("Failed to open link:", link, error);
      });
  };

  const hasSocialLink = (social: { type: SocialType }) =>
    Boolean(getSocialUrl(social));

  // Trim so whitespace-only bios are treated the same as a missing bio.
  const bio = user?.bio?.trim();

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

      {bio ? (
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
            {bio}
          </Text>
        </View>
      ) : null}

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
          .map((item) => (
            <TouchableOpacity
              key={item.type}
              onPress={() => openSocialLink(item)}
            >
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
