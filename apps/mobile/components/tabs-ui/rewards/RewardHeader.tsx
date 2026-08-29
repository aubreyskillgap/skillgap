import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronLeftIcon } from 'react-native-heroicons/outline';
import { Router } from '@/services/router';
import { useTheme } from '@/hooks/useThemeContext';
import SkIcon from '../../../assets/icons/sk.svg';

interface RewardHeaderProps {
  balance: number;
}

export const RewardHeader: React.FC<RewardHeaderProps> = ({ balance }) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
        <ChevronLeftIcon size={24} color={isDark ? '#fff' : '#111827'} />
      </TouchableOpacity>
      
      <Text style={[styles.title, { color: isDark ? '#fff' : '#111827' }]}>Rewards</Text>
      
      <View style={styles.balanceContainer}>
        <Text style={[styles.balanceText, { color: isDark ? '#D1D5DB' : '#4B5563' }]}>
          {balance.toLocaleString()}
        </Text>
        <View style={styles.iconCircle}>
          <SkIcon width={16} height={16} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  backButton: {
    padding: 5,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    position: 'absolute',
    left: '50%',
    marginLeft: -35, // Approximate center
  },
  balanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceText: {
    fontSize: 14,
    fontWeight: '600',
  },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
