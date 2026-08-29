import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { Router } from "@/services/router";
import { useSubcategories } from "@/hooks/api/queries/useCategories";
import { useSavePreferredCategories } from "@/hooks/api/mutations/useSavePreferences";
import { ToastBox } from "@/services/toast";
import { useTheme } from "@/hooks/useThemeContext";

const PreferredGames = () => {
  const { data: subcategories, isLoading } = useSubcategories();
  const { mutateAsync: savePreferences, isPending } = useSavePreferredCategories();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { theme } = useTheme();

  // Group subcategories by parent name
  const groupedCategories = useMemo(() => {
    if (!subcategories) return {};
    const groups: Record<string, typeof subcategories> = {};
    subcategories.forEach((cat: any) => {
      const parentName = cat.parent?.name || "Other";
      if (!groups[parentName]) {
        groups[parentName] = [];
      }
      groups[parentName].push(cat);
    });
    return groups;
  }, [subcategories]);

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleContinue = async () => {
    if (selectedIds.length < 5) {
      ToastBox("error", "Please select at least 5 categories");
      return;
    }

    try {
      const res = await savePreferences(selectedIds);
      if (res.success) {
        Router.replace("/(tabs)/mainApp"); // Navigate to main app after success
      }
    } catch (err) {
      // Error handled by mutation
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme == false ? "#fff" : "#141414" }]}>
        <ActivityIndicator size="large" color="#1D9BF0" />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme == false ? "#fff" : "#141414" }]}>
      <StatusBar
        backgroundColor={theme === false ? "#fff" : "#141414"}
        barStyle={theme === false ? "dark-content" : "light-content"}
      />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
          <ChevronLeftIcon size={28} color={theme == false ? "#000" : "#fff"} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: theme == false ? "#101828" : "#fff" }]}>Preferred Games</Text>
        <Text style={[styles.subtitle, { color: theme == false ? "#475467" : "#8F8F8F" }]}>
          Select at least 5 games you'll love to keep in touch with. This will help us personalize your experience
        </Text>

        {Object.entries(groupedCategories).map(([parentName, cats]) => (
          <View key={parentName} style={styles.categoryGroup}>
            <Text style={[styles.groupTitle, { color: theme == false ? "#667085" : "#8F8F8F" }]}>{parentName}</Text>
            <View style={styles.chipContainer}>
              {cats.map((cat: any) => {
                const isSelected = selectedIds.includes(cat.id);
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => toggleSelection(cat.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: theme == false ? "#fff" : "#1D1F20", borderColor: theme == false ? "#D0D5DD" : "#FFFFFF4A" },
                      isSelected && styles.chipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: theme == false ? "#101828" : "#fff" },
                        isSelected && styles.chipTextSelected,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme == false ? "#fff" : "#141414", borderTopColor: theme == false ? "#F2F4F7" : "#141414" }]}>
        <TouchableOpacity
          onPress={handleContinue}
          disabled={isPending || selectedIds.length < 5}
          style={[
            styles.continueButton,
            
            (isPending || selectedIds.length < 5) && { backgroundColor: theme == false ? "#D0D5DD" : "#8F8F8F" },
            (isPending || selectedIds.length < 5) && styles.continueButtonDisabled,
          ]}
        >
          {isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[styles.continueButtonText, { color: theme == false ? "#fff" : "#141414" }]}>
              Confirm
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default PreferredGames;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    // backgroundColor: "#fff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginTop: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
  },
  progressText: {
    fontSize: 14,
    color: "#667085",
    fontWeight: "500",
  },
  scrollContent: {
    paddingHorizontal: 25,
    paddingTop: 20,
    paddingBottom: 100,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    // color: "#101828",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: "#475467",
    lineHeight: 22,
    marginBottom: 32,
  },
  categoryGroup: {
    marginBottom: 24,
  },
  groupTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#667085",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 12,
  },
  chipContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    // borderColor: "#D0D5DD",
    // backgroundColor: "#fff",
  },
  chipSelected: {
    borderColor: "#1D9BF0",
    backgroundColor: "#EBF5FF",
  },
  chipText: {
    fontSize: 14,
    color: "#344054",
    fontWeight: "500",
  },
  chipTextSelected: {
    color: "#1D9BF0",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 25,
    paddingTop: 15,
    paddingBottom: 30,
    // backgroundColor: "#fff",
    borderTopWidth: 1,
    // borderTopColor: "#F2F4F7",
  },
  continueButton: {
    height: 56,
    borderRadius: 28,
    backgroundColor: "#1D9BF0",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#1D9BF0",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  continueButtonDisabled: {
    // backgroundColor: "#D0D5DD",
    shadowOpacity: 0,
    elevation: 0,
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: "600",
    // color: "#fff",
  },
});
