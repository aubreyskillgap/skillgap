import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';

interface RewardTabsProps {
  activeTab: 'Active' | 'Claimed';
  onTabChange: (tab: 'Active' | 'Claimed') => void;
}

export const RewardTabs: React.FC<RewardTabsProps> = ({ activeTab, onTabChange }) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' }]}>
      <TouchableOpacity 
        style={[
          styles.tab, 
          activeTab === 'Active' && styles.activeTab,
          activeTab === 'Active' && isDark && styles.activeTabDark
        ]} 
        onPress={() => onTabChange('Active')}
      >
        <Text style={[
          styles.tabText, 
          activeTab === 'Active' ? styles.activeTabText : { color: '#9CA3AF' }
        ]}>
          Active
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[
          styles.tab, 
          activeTab === 'Claimed' && styles.activeTab,
          activeTab === 'Claimed' && isDark && styles.activeTabDark
        ]} 
        onPress={() => onTabChange('Claimed')}
      >
        <Text style={[
          styles.tabText, 
          activeTab === 'Claimed' ? styles.activeTabText : { color: '#9CA3AF' }
        ]}>
          Claimed
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    height: 48,
    borderRadius: 24,
    padding: 4,
    marginHorizontal: 20,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
  },
  activeTab: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  activeTabDark: {
    backgroundColor: '#374151',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
  },
  activeTabText: {
    color: '#020B12',
    fontWeight: '500',
  },
});
