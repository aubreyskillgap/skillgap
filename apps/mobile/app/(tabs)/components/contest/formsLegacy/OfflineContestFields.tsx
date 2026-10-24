import Input from "@/components/ui/Input";
import ThemedSwitch from "@/components/ui/ThemedSwitch";
import { IOtherUserRecord } from "@/services/user";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import React from "react";
import { Control, Controller } from "react-hook-form";
import { Text, TouchableOpacity, View } from "react-native";

interface OfflineContestFieldsProps {
  control: Control<any>;
  theme: boolean | null;
  isGroupContest: boolean;
  tagError: boolean;
  opponentRecord: IOtherUserRecord | null;
  addedOpponents: { id: string; username: string }[];
  onAddOpponent: () => void;
  onRemoveOpponent: (id: string) => void;
  onSkillTagChange: (val: string) => void;
  onGroupContestChange: (val: boolean) => void;
  skillTagError?: string;
  isTeamBased: boolean;
  categoryIsTeamBased: boolean;
}

const OfflineContestFields: React.FC<OfflineContestFieldsProps> = ({
  control,
  theme,
  isGroupContest,
  tagError,
  addedOpponents,
  onAddOpponent,
  onRemoveOpponent,
  onSkillTagChange,
  onGroupContestChange,
  skillTagError,
  isTeamBased,
  categoryIsTeamBased,
}) => {
  return (
    <>
      {/* Opponent Section */}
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
              Group Contest
            </Text>
            <Text style={{ fontSize: 12, color: "#8F8F8F", fontWeight: "400" }}>
              This will enable you to invite other users to join your contest
            </Text>
          </View>
          <Controller
            control={control}
            name="isGroup"
            render={({ field: { onChange, value } }) => (
              <ThemedSwitch
                value={value}
                onValueChange={(val) => {
                  onChange(val);
                  onGroupContestChange(val);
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
                  placeholder="Enter skillgap tag"
                  onChangeText={(val) => {
                    onChange(val);
                    onSkillTagChange(val);
                  }}
                  value={value}
                  error={
                    skillTagError ||
                    (tagError
                      ? "Skillgap user with tag does not exist"
                      : undefined)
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

        {isGroupContest && (
          <View style={{ marginTop: 15 }}>
            <TouchableOpacity
              onPress={onAddOpponent}
              style={{
                borderWidth: 1,
                borderColor: "#338AF3",
                borderRadius: 24,
                paddingVertical: 12,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                width: "100%",
              }}
            >
              <AntDesign
                name="plus"
                size={18}
                color="#338AF3"
                style={{ marginRight: 8 }}
              />
              <Text
                style={{ color: "#338AF3", fontWeight: "500", fontSize: 14 }}
              >
                Add opponent
              </Text>
            </TouchableOpacity>

            {/* Added Opponents Chips */}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                marginTop: 15,
              }}
            >
              {addedOpponents.map((opp) => (
                <View
                  key={opp.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: "#338AF3",
                    backgroundColor: "#E7F4FD",
                  }}
                >
                  <Text
                    style={{
                      color: "#1D9BF0",
                      fontWeight: "500",
                      fontSize: 12,
                      marginRight: 6,
                    }}
                  >
                    @{opp.username}
                  </Text>
                  <TouchableOpacity onPress={() => onRemoveOpponent(opp.id)}>
                    <Ionicons name="close-circle" size={16} color="#1D9BF0" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    </>
  );
};

export default OfflineContestFields;
