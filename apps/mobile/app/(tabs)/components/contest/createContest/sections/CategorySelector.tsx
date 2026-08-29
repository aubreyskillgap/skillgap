import React, { useState } from "react";
import { BlurView } from "expo-blur";
import { Modal, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from "react-native";
import Categories from "@/components/tabs-ui/categories";
import { IContestCategory } from "@/services/contest";
import { SectionProps, ContestEnvironment } from "../types";
import { Ionicons, AntDesign } from "@expo/vector-icons";

interface CategorySelectorProps extends SectionProps {
  environment: ContestEnvironment;
  categoriesMap: IContestCategory[];
  onCategorySelected: (categories: IContestCategory[]) => void;
  error?: string;
}

const CategorySelector: React.FC<CategorySelectorProps> = ({
  theme,
  environment,
  categoriesMap,
  onCategorySelected,
  error,
}) => {
  const [showModal, setShowModal] = useState(false);

  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: error ? "#ff4444" : theme === false ? "#E7F4FD" : "#27292B",
      width: "90%",
      borderWidth: 1,
      borderRadius: 8,
      marginLeft: "auto",
      marginRight: "auto",
      padding: 15,
      marginTop: 15,
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: theme === false ? "#666" : "#aaa",
      marginBottom: 8,
    },
    title: {
      fontSize: 16,
      fontWeight: "600",
      color: theme === false ? "#000" : "#fff",
      marginBottom: 5,
    },
    subtitle: {
      fontSize: 12,
      color: "#8F8F8F",
      fontWeight: "400",
      marginBottom: 15,
    },
    selector: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: theme === false ? "#F5F5F5" : "#27292B",
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    selectorText: {
      fontSize: 14,
      color: "#A3A3A3",
      marginLeft: 8,
    },
    tagContainer: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      rowGap: 10,
      marginTop: 5,
    },
    tag: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
      borderWidth: 1,
      borderStyle: "dashed",
    },
    tagText: {
      fontWeight: "500",
      fontSize: 12,
    },
    separator: {
      paddingHorizontal: 10,
    },
    separatorText: {
      fontSize: 24,
      color: "#D1D5DB",
      fontWeight: "300",
    },
    errorText: {
      color: "#ff4444",
      fontSize: 12,
      marginTop: 5,
    },
  });

  const handleSelect = (categories: IContestCategory[]) => {
    setShowModal(false);
    onCategorySelected(categories);
  };

  const hasSelection = categoriesMap.length > 0;

  return (
    <>
      <View style={styles.container}>
        {!hasSelection ? (
          <View>
            <Text style={styles.title}>Category</Text>
            <TouchableOpacity style={styles.selector} onPress={() => setShowModal(true)}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons name="filter" size={16} color="#A3A3A3" />
                <Text style={styles.selectorText}>Select a Category</Text>
              </View>
              <Ionicons name="chevron-down" size={16} color="#A3A3A3" />
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={styles.title}>Selected Category</Text>
              <TouchableOpacity onPress={() => setShowModal(true)}>
                <AntDesign name="edit" size={24} color="#1D9BF0" />
              </TouchableOpacity>
            </View>
            <Text style={styles.subtitle}>
              All result from your selections ranging from main to sub categories
            </Text>

            <View style={styles.tagContainer}>
              {categoriesMap.map((cat, index) => (
                <React.Fragment key={cat.id || index}>
                  <View
                    style={[
                      styles.tag,
                      {
                        backgroundColor:
                          index % 3 === 0 ? "#EFE0FF" : index % 3 === 1 ? "#E2FEE6" : "#FFFAE5",
                        borderColor:
                          index % 3 === 0 ? "#6700D6" : index % 3 === 1 ? "#4AF766" : "#FFDA44",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        {
                          color:
                            index % 3 === 0 ? "#6700D6" : index % 3 === 1 ? "#15803D" : "#DBBC1C",
                        },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </View>
                  {index < categoriesMap.length - 1 && (
                    <View style={styles.separator}>
                      <Text style={styles.separatorText}>/</Text>
                    </View>
                  )}
                </React.Fragment>
              ))}
            </View>
          </View>
        )}
        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>

      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <TouchableWithoutFeedback>
          <View style={{ height: "100%" }}>
            <BlurView
              intensity={80}
              tint="systemMaterialDark"
              style={{ flex: 1, justifyContent: "flex-end" }}
            >
              <TouchableWithoutFeedback>
                <Categories
                  onSelected={handleSelect}
                  close={() => setShowModal(false)}
                  mode={environment}
                />
              </TouchableWithoutFeedback>
            </BlurView>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
};

export default CategorySelector;
