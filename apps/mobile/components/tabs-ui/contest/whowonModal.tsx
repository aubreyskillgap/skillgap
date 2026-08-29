import { useTheme } from "@/hooks/useThemeContext";
import { IContest } from "@/services/contest";
import { Media } from "@/services/media";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import NetworkImage from "../networkImage";
interface IWhoWonModal {
  confirmed: (userId: string) => void;
  close: () => void;
  contest: IContest | null;
  isLoading?: boolean;
}
const WhoWonModal = ({ confirmed, close, contest, isLoading }: IWhoWonModal) => {
  const [selectedUser, setSelectedUser] = useState<string | null>();
  const { theme } = useTheme();
  const ModalStyles = StyleSheet.create({
    modalContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.7)",
    },
    modalContent: {
      backgroundColor: theme == false ? "#ffffff" : "#141414",
      padding: 20,
      borderRadius: 10,
      alignItems: "center",
      width: "85%",
    },
    warningIcon: {
      width: 80,
      height: 80,
      marginBottom: 10,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: theme == false ? "#000000" : "#FFF",
    },
    modalText: {
      color: "#AAA",
      fontSize: 14,
      textAlign: "center",
      marginVertical: 10,
    },
    buttonRow: {
      flexDirection: "row",
      marginTop: 20,
      gap: 20,
    },
    yesButton: {
      borderColor: "#D42620",
      borderWidth: 2,
      paddingVertical: 10,
      paddingHorizontal: 25,
      borderRadius: 100,
      marginRight: 10,
      width: 100,
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
    },
    yesText: {
      color: "#FF4444",
      fontSize: 16,
      fontWeight: "bold",
    },
    noButton: {
      backgroundColor: "#D42620",
      paddingVertical: 10,
      paddingHorizontal: 25,
      borderRadius: 100,
      width: 100,
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
    },
    noText: {
      color: "#FFF",
      fontSize: 16,
      fontWeight: "bold",
    },
  });

  const handleConfirm = () => {
    if (isLoading || !selectedUser) {
      return;
    }
    confirmed(selectedUser);
  };
  

  return (
    <Modal animationType="fade" transparent={true}>
      <TouchableOpacity
        onPress={() => close()}
        style={ModalStyles.modalContainer}
        activeOpacity={1}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={ModalStyles.modalContent}
        >
          <Text
            style={{
              color: theme === false ? "#000000" : "#ffffff",
              fontSize: 18,
              fontWeight: "bold",
              textAlign: "center",
              marginBottom: 4,
            }}
          >
            Who won?
          </Text>
          <Text
            style={{
              color: "#9ca3af",
              fontSize: 12,
              textAlign: "center",
              marginBottom: 20,
            }}
          >
            Approved user will take the total stake (Winning prize)
          </Text>

          {contest?.isTeamBased ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 12,
                width: "100%",
              }}
            >
              {contest.teams?.filter((team) => !!team.captainId).map((team) => (
                <TouchableOpacity
                  key={team.id}
                  onPress={() => setSelectedUser(team.captainId!)}
                  style={{
                    backgroundColor:
                      selectedUser === team.captainId
                        ? "#1D9BF033"
                        : "transparent",
                    padding: 12,
                    borderRadius: 12,
                    alignItems: "center",
                    borderWidth: 1,
                    borderColor:
                      selectedUser === team.captainId
                        ? "#1D9BF0"
                        : theme === false ? "#E5E7EB" : "#313335",
                    width: "45%",
                  }}
                >
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#1D9BF0", justifyContent: 'center', alignItems: 'center', marginBottom: 8 }}>
                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>{team.teamName.charAt(0)}</Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: theme === false ? "#000000" : "#ffffff",
                      fontSize: 13,
                      fontWeight: "600",
                      textAlign: "center",
                    }}
                  >
                    {team.teamName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : contest?.isGroup ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 12,
                width: "100%",
                maxHeight: 300,
              }}
            >
              {contest.participants
                ?.filter((p) => p.status === "accepted")
                .map((participant) => (
                  <TouchableOpacity
                    key={participant.userId}
                    onPress={() => setSelectedUser(participant.userId)}
                    style={{
                      backgroundColor:
                        selectedUser === participant.userId
                          ? "#1D9BF033"
                          : "transparent",
                      padding: 12,
                      borderRadius: 12,
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor:
                        selectedUser === participant.userId
                          ? "#1D9BF0"
                          : theme === false ? "#E5E7EB" : "#313335",
                      width: "45%",
                    }}
                  >
                    <NetworkImage
                      uri={Media.GetProfileImageUris(participant.user?.image).small}
                      loadingUri={require("../../../assets/images/profile-img.png")}
                      style={{ width: 44, height: 44, borderRadius: 22, marginBottom: 8 }}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: theme === false ? "#000000" : "#ffffff",
                        fontSize: 13,
                        fontWeight: "600",
                        textAlign: "center",
                      }}
                    >
                      @{participant.user?.username || "user"}
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>
          ) : (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 8,
                paddingVertical: 8,
                gap: 5,
                borderRadius: 10,
                width: "100%",
              }}
            >
              <TouchableOpacity
                onPress={() => setSelectedUser(contest?.hostId)}
                style={{
                  backgroundColor:
                    selectedUser === contest?.hostId
                      ? "#1D9BF033"
                      : "transparent",
                  paddingVertical: 20,
                  borderRadius: 12,
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor:
                    selectedUser === contest?.hostId
                      ? "#1D9BF0"
                      : theme === false ? "#E5E7EB" : "#313335",
                  flex: 1,
                  maxWidth: 120,
                }}
              >
                <NetworkImage
                  uri={Media.GetProfileImageUris(contest?.host?.image).original}
                  loadingUri={require("../../../assets/images/profile-img.png")}
                  style={{ width: 50, height: 50, borderRadius: 25, marginBottom: 8 }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme === false ? "#000000" : "#ffffff",
                    fontSize: 14,
                    fontWeight: "600",
                    textAlign: "center",
                    width: "90%",
                  }}
                >
                  @{contest?.host?.username}
                </Text>
              </TouchableOpacity>

              <Image
                source={require("../../../assets/images/vs.png")}
                style={{ width: 30, height: 30 }}
                resizeMode="contain"
              />

              <TouchableOpacity
                onPress={() => setSelectedUser(contest?.opponent?.id)}
                style={{
                  backgroundColor:
                    selectedUser === contest?.opponent?.id
                      ? "#1D9BF033"
                      : "transparent",
                  paddingVertical: 20,
                  borderRadius: 12,
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor:
                    selectedUser === contest?.opponent?.id
                      ? "#1D9BF0"
                      : theme === false ? "#E5E7EB" : "#313335",
                  flex: 1,
                  maxWidth: 120,
                }}
              >
                <NetworkImage
                  uri={Media.GetProfileImageUris(contest?.opponent?.image).original}
                  loadingUri={require("../../../assets/images/profile-img.png")}
                  style={{ width: 50, height: 50, borderRadius: 25, marginBottom: 8 }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme === false ? "#000000" : "#ffffff",
                    fontSize: 14,
                    fontWeight: "600",
                    textAlign: "center",
                    width: "90%",
                  }}
                >
                  @{contest?.opponent?.username || "Opponent"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Done Button */}
          <TouchableOpacity
            style={{
              backgroundColor: "#1D9BF0",
              paddingVertical: 12,
              borderRadius: 100,
              alignItems: "center",
              width: "100%",
              marginTop: 24,
              opacity: selectedUser ? 1 : 0.6,
            }}
            onPress={handleConfirm}
            disabled={!selectedUser}
          >
            {isLoading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text
                style={{
                  color: "#ffffff",
                  fontWeight: "bold",
                  fontSize: 16,
                }}
              >
                Done
              </Text>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

export default WhoWonModal;
