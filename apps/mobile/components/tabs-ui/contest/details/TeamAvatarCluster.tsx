import React from "react";
import { View, Text, StyleSheet } from "react-native";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { Media } from "@/services/media";
import { IContestParticipant } from "@/services/contest";

interface TeamAvatarClusterProps {
  participants?: IContestParticipant[];
  size?: number;
  theme: boolean | null;
}

export const TeamAvatarCluster: React.FC<TeamAvatarClusterProps> = ({
  participants = [],
  size = 70,
  theme,
}) => {
  const displayCount = 3;
  const clusterParticipants = participants.slice(0, displayCount);
  const remainingCount = Math.max(0, participants.length - displayCount);
  
  // Calculate relative sizes
  const avatarSize = size * 0.6;
  const dotSize = size * 0.15;
  const borderColor = theme === false ? "#FFFFFF" : "#1D1F20";
  
  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Decorative Dots */}
      <View style={[styles.dot, { backgroundColor: "#FF59AC", top: "10%", left: "5%", width: dotSize * 1.5, height: dotSize * 1.5, borderRadius: 999 }]} />
      <View style={[styles.dot, { backgroundColor: "#FF914D", top: "5%", left: "20%", width: dotSize * 0.8, height: dotSize * 0.8, borderRadius: 999 }]} />
      <View style={[styles.dot, { backgroundColor: "#FFBE0B", top: "15%", right: "10%", width: dotSize * 0.6, height: dotSize * 0.6, borderRadius: 999 }]} />
      <View style={[styles.dot, { backgroundColor: "#3A86FF", bottom: "10%", right: "5%", width: dotSize * 1.2, height: dotSize * 1.2, borderRadius: 999 }]} />

      {/* Avatars */}
      {clusterParticipants.length > 0 ? (
        <>
          {/* Top Primary */}
          <View style={[styles.avatarWrapper, { top: 0, left: size * 0.1, zIndex: 1 }]}>
            <NetworkImage
              loadingUri={require("@/assets/images/profile-img.png")}
              uri={Media.GetProfileImageUris(clusterParticipants[0]?.user?.image).small}
              style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, borderWidth: 2, borderColor }}
            />
          </View>

          {/* Bottom Left */}
          {clusterParticipants.length > 1 && (
            <View style={[styles.avatarWrapper, { bottom: size * 0.05, left: 0, zIndex: 2 }]}>
              <NetworkImage
                loadingUri={require("@/assets/images/profile-img.png")}
                uri={Media.GetProfileImageUris(clusterParticipants[1]?.user?.image).small}
                style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, borderWidth: 2, borderColor }}
              />
            </View>
          )}

          {/* Bottom Right or Count Overlay */}
          <View style={[styles.avatarWrapper, { bottom: 0, right: 0, zIndex: 3 }]}>
            {remainingCount > 1 ? (
              <View 
                style={{ 
                  width: avatarSize, 
                  height: avatarSize, 
                  borderRadius: avatarSize / 2, 
                  backgroundColor: "#10B981", 
                  justifyContent: "center", 
                  alignItems: "center",
                  borderWidth: 2,
                  borderColor
                }}
              >
                <Text style={{ color: "#FFF", fontSize: avatarSize * 0.35, fontWeight: "700" }}>
                  +{remainingCount}
                </Text>
              </View>
            ) : clusterParticipants.length > 2 ? (
              <NetworkImage
                loadingUri={require("@/assets/images/profile-img.png")}
                uri={Media.GetProfileImageUris(clusterParticipants[2]?.user?.image).small}
                style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, borderWidth: 2, borderColor }}
              />
            ) : null}
          </View>
        </>
      ) : (
        <View style={[styles.avatarWrapper, { top: size * 0.2, left: size * 0.2 }]}>
           <NetworkImage
              loadingUri={require("@/assets/images/groupAvatar2.png")}
              uri=""
              style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }}
            />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "relative",
  },
  avatarWrapper: {
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  dot: {
    position: "absolute",
    opacity: 0.6,
  }
});
