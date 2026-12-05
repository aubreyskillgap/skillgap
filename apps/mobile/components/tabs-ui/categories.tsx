import { useTheme } from "@/hooks/useThemeContext";
import { useCategories } from "@/hooks/api/queries/useCategories";
import { Contest, IContestCategory } from "@/services/contest";
import { Media } from "@/services/media";
import { useState } from "react";
import { FlatList, ScrollView, Text, TouchableOpacity, View } from "react-native";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "react-native-heroicons/outline";
import GetColoredCategoryBubbles from "@/components/tabs-ui/coloredCategorybubbles";
import NetworkImage from "@/components/tabs-ui/networkImage";
import { YouTubeSkeletonList } from "@/components/tabs-ui/skelentonLoader";

interface ICategories {
  close: () => void;
  onSelected: (categories: IContestCategory[]) => void;
  mode?: 'online' | 'offline';
}

const Categories = ({ close, onSelected, mode }: ICategories) => {
  const { theme } = useTheme();

  const [stage, setStage] = useState<
    "Categories" | "Sub Categories" | "Filter"
  >("Categories");

  const [viewParentId, setViewParentId] = useState<string | null>(null);
  const { data: categoriesList = [], isLoading } = useCategories(viewParentId, mode);

  const [selectedCategories, setSelectedCategories] = useState<
    IContestCategory[]
  >([]);

  const handleClose = () => {
    if (stage === "Categories") close();
    else {
      setStage("Categories");
      setViewParentId(null);
    }
  };

  const handleCategorySelected = (category: IContestCategory) => {
    const isMainCategory = category.parentId === null;

    const categoryMap = [...selectedCategories];

    if (isMainCategory) {
      // reset category map if selecting a top-level category
      categoryMap.length = 0;
    }

    categoryMap.push(category);
    setSelectedCategories(categoryMap);

    const hasValidChildren = category.children?.some((child) => {
      if (!mode) return true;
      return child.mode === mode || child.mode === "both";
    });

    if (hasValidChildren) {
      setViewParentId(category.id);
      setStage("Sub Categories");
    } else {
      setStage("Filter");
    }
  };

  const handleApply = () => {
    if (selectedCategories.length === 0) {
      close();
      return;
    }
    onSelected(selectedCategories);
  };

  return (
    <View
      style={{
        width: "100%",
        maxHeight: "90%",
        backgroundColor: !theme ? "#ffffff" : "#141414",
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: 60,
          justifyContent: "center",
          backgroundColor: !theme ? "#F8F8F8" : "#1D1F20",
          borderBottomWidth: 1,
          borderBottomColor: !theme ? "#EFEFEF" : "#27292B",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            width: "60%",
            justifyContent: "space-between",
          }}
        >
          <View className="">
            <TouchableOpacity
              onPress={handleClose}
              className={` w-[0px] rounded-full`}
              style={{ paddingLeft: 10 }}
            >
              <ChevronLeftIcon
                size={25}
                color={!theme ? "#292D32" : "#ffffff"}
              />
            </TouchableOpacity>
          </View>

          <Text
            style={{
              fontSize: 16,
              fontWeight: "600",
              color: `${!theme ? "#000000" : "#ffffff"}`,
            }}
          >
            {stage}
          </Text>
        </View>
      </View>
      <View style={{ flexShrink: 1 }}>
        {stage === "Filter" ? (
          <>
            <Text
              style={{
                color: "#8F8F8F",
                fontWeight: "600",
                paddingLeft: 12,
                paddingTop: 5,
                fontSize: 18,
              }}
            >
              Selected Categories
            </Text>
            <Text
              style={{
                color: "#8F8F8F",
                fontWeight: "400",
                paddingLeft: 12,
                paddingTop: 5,
                fontSize: 10,
              }}
            >
              All result from your selections ranging from main to sub categories
            </Text>
            <Text
              style={{
                color: "#8F8F8F",
                fontWeight: "400",
                paddingLeft: 12,
                paddingTop: 5,
                paddingBottom: 16,
                fontSize: 10,
              }}
            >
              <GetColoredCategoryBubbles data={selectedCategories} />
            </Text>
            <TouchableOpacity
              onPress={handleApply}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#3B82F6",
                borderRadius: 16,
                paddingHorizontal: 16,
                paddingVertical: 16,
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "600" }}>
                Apply
              </Text>
            </TouchableOpacity>
          </>
        ) : stage === "Sub Categories" ? (
          <>
            <Text
              style={{
                color: "#8F8F8F",
                fontWeight: "400",
                paddingLeft: 12,
                paddingTop: 5,
                fontSize: 10,
              }}
            >
              {selectedCategories.reduce((prev, curr, index) => {
                return (
                  prev +
                  curr.name +
                  (index < selectedCategories.length - 1 ? ". " : "")
                );
              }, "")}
            </Text>

            {isLoading ? (
              <YouTubeSkeletonList
                count={5}
                width={"100%"}
                height={100}
                dark={theme ?? false}
                contentContainerStyle={{
                  marginTop: 10,
                  gap: 10,
                  marginHorizontal: "auto",
                  width: "90%",
                }}
              />
            ) : (
              <FlatList
                data={categoriesList}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ padding: 12, paddingBottom: 50 }}
                ListEmptyComponent={() => (
                  <Text
                    style={{
                      color: theme ? "#fff" : "#000",
                      opacity: 0.6,
                      textAlign: "center",
                      marginTop: 20,
                    }}
                  >
                    No sub categories found
                  </Text>
                )}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      borderRadius: 12,
                      marginBottom: 12,
                    }}
                    onPress={() => handleCategorySelected(item)}
                  >
                    <NetworkImage
                      loadingUri={require("../../assets/images/icon.png")}
                      uri={Media.GetCategoryImageUris(item.image)?.medium}
                      style={{
                        width: 100,
                        height: 65,
                        borderRadius: 8,
                        marginRight: 12,
                      }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: "600",
                          color: !theme ? "#000000" : "#ffffff",
                        }}
                      >
                        {item.name}
                      </Text>
                    </View>
                    {item.children?.some((child) => !mode || child.mode === mode || child.mode === "both") && (
                      <View
                        style={{
                          width: 31,
                          height: 63,
                          backgroundColor: "#7900FB",
                          borderTopRightRadius: 4,
                          borderBottomRightRadius: 4,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <ChevronRightIcon color={"#ffffff"} />
                      </View>
                    )}
                  </TouchableOpacity>
                )}
              />
            )}
          </>
        ) : (
          // Main Categories
          <>
            {isLoading ? (
              <YouTubeSkeletonList
                count={3}
                width={"100%"}
                height={100}
                dark={theme ?? false}
                contentContainerStyle={{
                  marginTop: 10,
                  gap: 10,
                  marginHorizontal: "auto",
                  width: "90%",
                }}
              />
            ) : (
              <FlatList
                data={categoriesList}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 0, paddingTop: 10 }}
                ListEmptyComponent={() => (
                  <Text
                    style={{
                      color: theme ? "#fff" : "#000",
                      opacity: 0.6,
                      textAlign: "center",
                      marginTop: 20,
                    }}
                  >
                    No categories found
                  </Text>
                )}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    onPress={() => handleCategorySelected(item)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderRadius: 12,
                      padding: 12,
                      marginBottom: 5,
                    }}
                  >
                    <NetworkImage
                      loadingUri={require("../../assets/images/icon.png")}
                      uri={Media.GetCategoryImageUris(item.image)?.medium}
                      style={{
                        width: 100,
                        height: 65,
                        borderRadius: 8,
                        marginRight: 12,
                      }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: "600",
                          color: !theme ? "#000000" : "#ffffff",
                        }}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={{
                          width: 185,
                          height: 30,
                          fontSize: 10,
                          color: "#8F8F8F",
                        }}
                      >
                        {item.description}
                      </Text>
                    </View>

                    {item.children?.some((child) => !mode || child.mode === mode || child.mode === "both") && (
                      <View
                        style={{
                          width: 31,
                          height: 63,
                          backgroundColor: "#7900FB",
                          borderTopRightRadius: 4,
                          borderBottomRightRadius: 4,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <ChevronRightIcon color={"#ffffff"} />
                      </View>
                    )}
                  </TouchableOpacity>
                )}
              />
            )}
          </>
        )}
      </View>
    </View>
  );
};

export default Categories;
