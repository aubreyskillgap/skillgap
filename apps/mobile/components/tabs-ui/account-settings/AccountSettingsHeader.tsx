import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronLeftIcon } from 'react-native-heroicons/outline';
import { Router } from '@/services/router';
import { useTheme } from '@/hooks/useThemeContext';

interface AccountSettingsHeaderProps {
  title?: string;
}

export const AccountSettingsHeader: React.FC<AccountSettingsHeaderProps> = ({ title = "Account Settings" }) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  return (
    <View style={styles.container}>
      <TouchableOpacity 
        onPress={() => Router.back()}
        style={[styles.backButton, { backgroundColor: isDark ? '#1D1F20' : '#F7F7F7' }]}
      >
        <ChevronLeftIcon size={20} color={isDark ? '#FFFFFF' : '#000000'} />
      </TouchableOpacity>
      
      <Text style={[styles.title, { color: isDark ? '#FFFFFF' : '#000000' }]}>
        {title}
      </Text>
      
      {/* Spacer to keep title centered */}
      <View style={styles.spacer} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 56,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  spacer: {
    width: 40,
  }
});
