import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '@/hooks/useThemeContext';
import WarningRed from '@/assets/icons/warning-red.svg';

export const TagWarningBanner: React.FC = () => {
  const { theme } = useTheme();
  
  return (
    <View style={styles.container}>
      <WarningRed width={14} height={14} />
      <Text style={styles.text}>
        Your skill gap tag can only be changed twice in 12 months (a year)
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEEEB', 
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 20,
    marginTop: -8, 
  },
  text: {
    color: '#FB5631',
    fontSize: 10,
    marginLeft: 8,
    flex: 1,
  },
});
