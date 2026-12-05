import React, { ReactNode } from "react";
import { Text } from "react-native";
import { useTheme } from "@/hooks/useThemeContext";

interface ILabel {
  children: ReactNode;
}
const Label = ({ children }: ILabel) => {

  const { theme } = useTheme();

  return (
   <Text
  style={{
    color: theme == false ? '#000000' : '#FFFFFF',
    fontWeight: '500', 
  }}
>
  {children}
</Text>
  );
};

export default Label;
