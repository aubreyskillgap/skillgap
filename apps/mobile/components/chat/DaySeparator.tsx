import React from "react";
import { Text, View } from "react-native";
import { format, isToday, isYesterday } from "date-fns";

/**
 * UI-SPEC day label: `Today` / `Yesterday` / `MMMM d, yyyy`.
 */
export const formatDayLabel = (date: Date): string => {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "MMMM d, yyyy");
};

const DaySeparator = ({ date }: { date: Date }) => (
  <View style={{ alignItems: "center", paddingVertical: 12 }}>
    <Text
      style={{
        fontSize: 12,
        fontWeight: "600",
        textTransform: "uppercase",
        letterSpacing: 0.5,
        color: "#1D9BF0",
      }}
    >
      {formatDayLabel(date)}
    </Text>
  </View>
);

export default DaySeparator;
