import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';

interface BlockTabsProps {
  activeTab: 'block' | 'list';
  onTabChange: (tab: 'block' | 'list') => void;
}

export const BlockTabs: React.FC<BlockTabsProps> = ({ activeTab, onTabChange }) => {
  const { theme } = useTheme();
  const isDark = theme === true;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#1A1A1A' : '#EDEFF1' }]}>
      <TouchableOpacity
        style={[
          styles.tab,
          activeTab === 'block' && [styles.activeTab, { backgroundColor: '#fff' }]
        ]}
        onPress={() => onTabChange('block')}
      >
        <Text style={[styles.tabText, activeTab === 'block' ? styles.activeTabText : { color: '#9CA3AF' }]}>
          Block User
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[
          styles.tab,
          activeTab === 'list' && [styles.activeTab, { backgroundColor: '#fff' }]
        ]}
        onPress={() => onTabChange('list')}
      >
        <Text style={[styles.tabText, activeTab === 'list' ? styles.activeTabText : { color: '#9CA3AF' }]}>
          View Block List
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 24,
    padding: 3,
    marginVertical: 16,
    backgroundColor: '#F3F4F6',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 22,
  },
  activeTab: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '500',
  },
  activeTabText: {
    color: '#020B12',
  },
});
