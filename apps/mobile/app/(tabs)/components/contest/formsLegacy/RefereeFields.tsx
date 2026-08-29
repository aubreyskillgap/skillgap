import Input from "@/components/ui/Input";
import React from "react";
import { Control, Controller } from "react-hook-form";
import { Text, View } from "react-native";

interface RefereeFieldsProps {
  control: Control<any>;
  theme: boolean | null;
  refereeTagError?: string;
  refereeEmailError?: string;
  onRefereeTagChange: (val: string) => void;
  refereeEmail: string;
}

const RefereeFields: React.FC<RefereeFieldsProps> = ({
  control,
  theme,
  refereeTagError,
  refereeEmailError,
  onRefereeTagChange,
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
      <View style={{ marginTop: 15 }}>
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            color: theme == false ? "#000" : "#fff",
            paddingBottom: 5,
          }}
        >
          Referee (Optional)
        </Text>
        <Text
          style={{
            fontSize: 12,
            color: "#8F8F8F",
            fontWeight: "400",
            marginBottom: 10,
          }}
        >
          Invite someone to judge the results fairly.
        </Text>

        <Text
          style={{
            fontFamily: "General Sans Variable",
            fontWeight: "500",
            fontSize: 14,
            color: theme == false ? "#000" : "#fff",
          }}
        >
          Skillgap Tag
        </Text>
        <Controller
          control={control}
          name="refereeTag"
          render={({ field: { onChange, value } }) => (
            <Input
              placeholder="e.g @referee"
              onChangeText={(val) => {
                onChange(val);
                onRefereeTagChange(val);
              }}
              value={value}
              error={refereeTagError}
            />
          )}
        />

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginVertical: 10,
          }}
        >
          <View
            style={{
              flex: 1,
              height: 1,
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
            }}
          />
          <Text style={{ marginHorizontal: 15, color: "#8F8F8F", fontSize: 12 }}>
            Or
          </Text>
          <View
            style={{
              flex: 1,
              height: 1,
              backgroundColor: theme === false ? "#E7F4FD" : "#27292B",
            }}
          />
        </View>

        <View>
          <Text
            style={{
              fontFamily: "General Sans Variable",
              fontWeight: "500",
              fontSize: 14,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            Email Address (if not on skillgap)
          </Text>
          <Controller
            control={control}
            name="refereeEmail"
            render={({ field: { onChange, value } }) => (
              <Input
                placeholder="email@example.com"
                onChangeText={onChange}
                value={value}
                error={refereeEmailError}
              />
            )}
          />
        </View>
      </View>
    </View>
  );
};

export default RefereeFields;
