import Input from "@/components/ui/Input";
import ThemedSwitch from "@/components/ui/ThemedSwitch";
import { IOtherUserRecord } from "@/services/user";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import React from "react";
import { Control, Controller } from "react-hook-form";
import { Text, TouchableOpacity, View } from "react-native";

interface OnlineContestFieldsProps {
  control: Control<any>;
  theme: boolean | null;
  isChallengeOpen: boolean;
  tagError: boolean;
  opponentRecord: IOtherUserRecord | null;
  addedOpponents: { id: string; username: string }[];
  onAddOpponent: () => void;
  onRemoveOpponent: (id: string) => void;
  onSkillTagChange: (val: string) => void;
  onOpenChallengeChange: (val: boolean) => void;
  skillTagError?: string;
  isTeamBased: boolean;
  categoryIsTeamBased: boolean;
}

const OnlineContestFields: React.FC<OnlineContestFieldsProps> = ({
  control,
  theme,
  isChallengeOpen,
  tagError,
  addedOpponents,
  onAddOpponent,
  onRemoveOpponent,
  onSkillTagChange,
  onOpenChallengeChange,
  skillTagError,
  isTeamBased,
  categoryIsTeamBased,
}) => {
  return (
    <View
      style={{
        backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
        borderColor: theme == false ? "#E7F4FD" : "#27292B",
        width: "90%",
        borderWidth: 1,
        borderRadius: 8,
        marginLeft: "auto",
        marginRight: "auto",
        padding: 10,
        marginTop: 20,
        paddingBottom: 20,
      }}
    >
      <View
        style={{
          alignItems: "center",
          flexDirection: "row",
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <View style={{ width: "84%" }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: theme == false ? "#000" : "#fff",
              paddingBottom: 5,
            }}
          >
            Open challenge
          </Text>
          <Text style={{ fontSize: 12, color: "#8F8F8F", fontWeight: "400" }}>
            Time to rally the crowd! Others will get a heads-up to join your
            contest.
          </Text>
        </View>
        <Controller
          control={control}
          name="isOpen"
          render={({ field: { onChange, value } }) => (
            <ThemedSwitch
              value={value}
              onValueChange={(val) => {
                onChange(val);
                onOpenChallengeChange(val);
              }}
            />
          )}
        />
      </View>

      {/* Divider */}
      <View
        style={{
          width: 306,
          height: 0,
          borderTopWidth: 1,
          borderColor: theme == false ? "#F7F7F7" : "#27292B",
          marginTop: 10,
          paddingBottom: 10,
        }}
      />

      {!isTeamBased && (
        <>
          <Text
            style={{
              fontFamily: "General Sans Variable",
              fontWeight: "500",
              fontSize: 14,
              color: theme === false ? "#000" : "#fff",
              marginTop: 10,
            }}
          >
            Opponent's skillgap tag
          </Text>
          <Controller
            control={control}
            name="skillTag"
            render={({ field: { onChange, value } }) => (
              <Input
                placeholder="e.g @skillgap"
                onChangeText={(val) => {
                  onChange(val);
                  onSkillTagChange(val);
                }}
                value={isChallengeOpen ? "e.g @skillgap" : value}
                editable={!isChallengeOpen}
                error={
                  !isChallengeOpen
                    ? skillTagError ||
                      (tagError ? "Skillgap user with tag does not exist" : undefined)
                    : undefined
                }
              />
            )}
          />
        </>
      )}

      {/* Play as Team Toggle */}
      <View
        style={{
          width: 306,
          height: 0,
          borderTopWidth: 1,
          borderColor: theme == false ? "#F7F7F7" : "#27292B",
          marginTop: 15,
          paddingBottom: 10,
        }}
      />
      <View
        style={{
          alignItems: "center",
          flexDirection: "row",
          justifyContent: "space-between",
          width: "100%",
          marginTop: 5,
        }}
      >
        <View style={{ width: "84%" }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: theme == false ? "#000" : "#fff",
              paddingBottom: 5,
            }}
          >
            Play as Team
          </Text>
          <Text style={{ fontSize: 12, color: "#8F8F8F", fontWeight: "400" }}>
            Form teams with your friends for a group vs group contest.
          </Text>
        </View>
        <Controller
          control={control}
          name="isTeamBased"
          render={({ field: { onChange, value } }) => (
            <ThemedSwitch
              value={value}
              disabled={categoryIsTeamBased}
              onValueChange={(val) => {
                onChange(val);
              }}
            />
          )}
        />
      </View>
    </View>
  );
};

export default OnlineContestFields;
