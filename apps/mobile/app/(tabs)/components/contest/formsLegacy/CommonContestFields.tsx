import { IContestCategory } from "@/services/contest";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Control, Controller } from "react-hook-form";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import {
  heightPercentageToDP as hp,
} from "react-native-responsive-screen";

interface CommonContestFieldsProps {
  control: Control<any>;
  theme: boolean | null;
  categoryId: string;
  categoriesMap: IContestCategory[];
  hashtags: string[];
  description: string;
  balance: { left: string | number; right: string | number };
  onShowCategories: () => void;
  onAddHashtag: (tag: string) => void;
  onRemoveHashtag: (tag: string) => void;
  stakeError?: string;
  categoryError?: string;
  isOffline: boolean;
}

const CommonContestFields: React.FC<CommonContestFieldsProps> = ({
  control,
  theme,
  categoryId,
  categoriesMap,
  hashtags,
  description,
  balance,
  onShowCategories,
  onAddHashtag,
  onRemoveHashtag,
  stakeError,
  categoryError,
  isOffline,
}) => {
  const [stakeFocused, setStakeFocused] = useState(false);
  const [manualHashtag, setManualHashtag] = useState("");

  const handleAddHashtag = () => {
    if (!manualHashtag.trim()) return;
    let tag = manualHashtag.trim();
    if (!tag.startsWith("#")) tag = `#${tag}`;
    tag = tag.replace(/\s+/g, "");
    onAddHashtag(tag);
    setManualHashtag("");
  };

  return (
    <>
      {/* Category selection */}
      <View
        style={{
          backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
          borderColor: theme == false ? "#E7F4FD" : "#27292B",
          borderWidth: 1,
          borderRadius: 8,
          width: "90%",
          marginLeft: "auto",
          marginRight: "auto",
          padding: 15,
          marginTop: 20,
        }}
      >
        {!categoryId ? (
          <View>
            <Text
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: theme == false ? "#000" : "#fff",
                paddingBottom: 5,
              }}
            >
              Categories
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: "#8F8F8F",
                fontWeight: "400",
                marginBottom: 15,
              }}
            >
              Select a category to help others find your contest.
            </Text>
            <TouchableOpacity
              style={{
                backgroundColor: theme === false ? "#F2F2F7" : "#27292B",
                flexDirection: "row",
                alignItems: "center",
                borderRadius: 12,
                paddingHorizontal: 16,
                paddingVertical: 12,
              }}
              onPress={onShowCategories}
            >
              <Ionicons name="filter" size={16} color="#A3A3A3" />
              <Text style={{ color: "#A3A3A3", marginLeft: 8, fontSize: 14 }}>
                Select Category
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme == false ? "#000" : "#fff",
                }}
              >
                Selected Categories
              </Text>
              <TouchableOpacity onPress={onShowCategories}>
                <AntDesign name="edit" size={24} color="#1D9BF0" />
              </TouchableOpacity>
            </View>
            <Text
              style={{
                fontSize: 14,
                color: "#8F8F8F",
                marginTop: 4,
                marginBottom: 15,
              }}
            >
              All result from your selections ranging from main to sub
              categories
            </Text>

            {/* Render Categories with separators */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexWrap: "wrap",
                rowGap: 10,
              }}
            >
              {categoriesMap.map((cat, index) => (
                <React.Fragment key={cat.id}>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderStyle: "dashed",
                      backgroundColor:
                        index % 3 === 0
                          ? "#EFE0FF"
                          : index % 3 === 1
                          ? "#E2FEE6"
                          : "#FFFAE5",
                      borderColor:
                        index % 3 === 0
                          ? "#6700D6"
                          : index % 3 === 1
                          ? "#4AF766"
                          : "#FFDA44",
                    }}
                  >
                    <Text
                      style={{
                        color:
                          index % 3 === 0
                            ? "#6700D6"
                            : index % 3 === 1
                            ? "#15803D"
                            : "#DBBC1C",
                        fontWeight: "500",
                        fontSize: 12,
                      }}
                    >
                      {cat.name}
                    </Text>
                  </View>
                  {index < categoriesMap.length - 1 && (
                    <View style={{ paddingHorizontal: 10 }}>
                      <Text
                        style={{
                          fontSize: 24,
                          color: "#D1D5DB",
                          fontWeight: "300",
                        }}
                      >
                        /
                      </Text>
                    </View>
                  )}
                </React.Fragment>
              ))}
            </View>

            {/* Hashtags Section */}
            <View style={{ marginTop: 25 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme == false ? "#000" : "#fff",
                }}
              >
                Hashtags
              </Text>

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 15,
                }}
              >
                {hashtags.map((tag, idx) => (
                  <View
                    key={idx}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: "#3B82F6",
                      backgroundColor: "#E7F4FD",
                    }}
                  >
                    <Text
                      style={{
                        color: "#1D9BF0",
                        fontWeight: "500",
                        fontSize: 12,
                        marginRight: 5,
                      }}
                    >
                      {tag}
                    </Text>
                    <TouchableOpacity onPress={() => onRemoveHashtag(tag)}>
                      <Ionicons name="close-circle" size={16} color="#1D9BF0" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {/* Manual Hashtag Entry */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginTop: 15,
                }}
              >
                <TextInput
                  placeholder="Add hashtag"
                  placeholderTextColor="#8F8F8F"
                  value={manualHashtag}
                  onChangeText={setManualHashtag}
                  onSubmitEditing={handleAddHashtag}
                  style={{
                    flex: 1,
                    backgroundColor: theme === false ? "#F2F2F7" : "#27292B",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 12,
                    color: theme === false ? "#000" : "#fff",
                  }}
                />
                <TouchableOpacity
                  onPress={handleAddHashtag}
                  style={{
                    marginLeft: 10,
                    backgroundColor: "#1D9BF0",
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <AntDesign name="plus" size={24} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
        {categoryError && (
          <Text style={{ color: "#F04438", fontSize: 12, marginTop: 4 }}>
            {categoryError}
          </Text>
        )}
      </View>

      {/* Stake & Description */}
      <View
        style={{
          backgroundColor: theme == false ? "#ffffff" : "#1D1F20",
          borderColor: theme == false ? "#E7F4FD" : "#27292B",
          borderWidth: 1,
          borderRadius: 8,
          width: "90%",
          marginLeft: "auto",
          marginRight: "auto",
          padding: 10,
          marginTop: 20,
        }}
      >
        <Text
          style={{
            fontFamily: "General Sans Variable",
            fontWeight: "500",
            fontSize: 14,
            color: theme == false ? "#000" : "#fff",
          }}
        >
          Stake
        </Text>

        <Controller
          control={control}
          name="stake"
          render={({ field: { onChange, value } }) => (
            <TextInput
              maxLength={10}
              placeholder="e.g #10,000"
              placeholderTextColor={"#8F8F8F"}
              inputMode="numeric"
              onFocus={() => setStakeFocused(true)}
              onBlur={() => setStakeFocused(false)}
              style={{
                borderWidth: stakeFocused ? 2 : 1,
                borderRadius: 24,
                borderColor: stakeError
                  ? "#F04438"
                  : stakeFocused
                  ? "#338AF3"
                  : "#D0D5DD",
                width: "100%",
                height: hp("5.5%"),
                color: theme === false ? "#000000" : "#ffffff",
                marginTop: 8,
                padding: 5,
                paddingLeft: 10,
                fontSize: 14,
              }}
              value={value ? String(value) : ""}
              onChangeText={(val) => {
                const cleaned = val.replace(/[^0-9]/g, "");
                onChange(Number(cleaned));
              }}
            />
          )}
        />
        {stakeError && (
          <Text style={{ color: "#F04438", fontSize: 12, marginTop: 4 }}>
            {stakeError}
          </Text>
        )}

        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            marginRight: 10,
            marginTop: 5,
          }}
        >
          <Text style={{ fontStyle: "italic", fontSize: 11, color: "#8F8F8F" }}>
            Balance:{" "}
          </Text>
          <Text
            style={{
              fontStyle: "italic",
              fontSize: 11,
              color: theme == false ? "#000" : "#fff",
            }}
          >
            &#8358;{balance.left}.{balance.right}
          </Text>
        </View>

        <Text
          style={{
            fontFamily: "General Sans Variable",
            fontWeight: "500",
            fontSize: 14,
            color: theme == false ? "#000" : "#fff",
            marginTop: 10,
          }}
        >
          Terms and Description
        </Text>

        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, value } }) => (
            <TextInput
              multiline
              maxLength={1000}
              value={value}
              onChangeText={onChange}
              placeholder={
                isOffline
                  ? "Type your contest terms and description here..."
                  : "Type here"
              }
              placeholderTextColor="#8F8F8F"
              style={{
                width: "100%",
                marginTop: 8,
                height: 150,
                borderWidth: 1,
                borderColor: "#D0D5DD",
                borderRadius: 8,
                padding: 10,
                fontSize: 14,
                color: theme === false ? "#000000" : "#ffffff",
                textAlignVertical: "top",
              }}
            />
          )}
        />
        <View
          style={{
            width: "100%",
            justifyContent: "flex-end",
            flexDirection: "row",
          }}
        >
          <Text style={{ fontSize: 10, color: "#8F8F8F", marginTop: 5 }}>
            {description.length}/1000 characters
          </Text>
        </View>
      </View>
    </>
  );
};

export default CommonContestFields;
