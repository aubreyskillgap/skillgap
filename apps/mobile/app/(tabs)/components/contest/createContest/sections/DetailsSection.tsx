import React from "react";
import { Controller } from "react-hook-form";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Input from "@/components/ui/Input";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import { SectionProps } from "../types";
import { KeyboardAvoidingView } from "react-native";

interface DetailsSectionProps extends SectionProps {
  hashtags: string[];
  onAddHashtag: (tag: string) => void;
  onRemoveHashtag: (tag: string) => void;
}

const DetailsSection: React.FC<DetailsSectionProps> = ({
  control,
  theme,
  hashtags,
  onAddHashtag,
  onRemoveHashtag,
}) => {
  const [newTag, setNewTag] = React.useState("");

  const styles = StyleSheet.create({
    container: {
      backgroundColor: theme === false ? "#ffffff" : "#1D1F20",
      borderColor: theme === false ? "#E7F4FD" : "#27292B",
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
    hashtagsContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 10,
    },
    hashtagPill: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: "#3B82F6",
      backgroundColor: theme === false ? "#E7F4FD" : "#1a2a3a",
    },
    hashtagText: {
      color: "#1D9BF0",
      fontSize: 12,
    },
    addRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 10,
      gap: 10,
    },
  });

  const handleAddTag = () => {
    if (newTag.trim()) {
      const formatted = newTag.startsWith("#") ? newTag : `#${newTag}`;
      onAddHashtag(formatted.replace(/\s+/g, ""));
      setNewTag("");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Description (Optional)</Text>
      <Controller
        control={control}
        name="description"
        render={({ field: { onChange, value } }) => (
          <Input
            placeholder="Describe your contest..."
            value={value}
            onChangeText={onChange}
            multiline
            numberOfLines={3}
          />
        )}
      />

      <Text style={[styles.label, { marginTop: 15 }]}>Hashtags</Text>
      <KeyboardAvoidingView style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Input
            placeholder="Add a hashtag"
            value={newTag}
            onChangeText={setNewTag}
            onSubmitEditing={handleAddTag}
          />
        </View>
        <TouchableOpacity 
          onPress={handleAddTag}
          style={{
            backgroundColor: "#1D9BF0",
            width: 44,
            height: 44,
            borderRadius: 12,
            marginTop: 5,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <AntDesign name="plus" size={24} color={theme === false ? "#fff" : "#141414"} />
        </TouchableOpacity>
      </KeyboardAvoidingView>

      {hashtags.length > 0 && (
        <View style={styles.hashtagsContainer}>
          {hashtags.map((tag) => (
            <TouchableOpacity
              key={tag}
              style={styles.hashtagPill}
              onPress={() => onRemoveHashtag(tag)}
            >
              <Text style={styles.hashtagText}>{tag}</Text>
              <Ionicons name="close" size={14} color="#1D9BF0" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

export default DetailsSection;
