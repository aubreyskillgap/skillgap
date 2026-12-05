import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';
import { useRewards } from '@/hooks/api/queries/useRewards';
import { useRewardBalance } from '@/hooks/api/queries/useRewardBalance';
import { useClaimReward } from '@/hooks/api/mutations/useClaimReward';

// Modular Components
import { RewardHeader } from '@/components/tabs-ui/rewards/RewardHeader';
import { RewardTabs } from '@/components/tabs-ui/rewards/RewardTabs';
import { RewardPromoBanner } from '@/components/tabs-ui/rewards/RewardPromoBanner';
import { RewardCard } from '@/components/tabs-ui/rewards/RewardCard';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function Rewards() {
  const { theme } = useTheme();
  const isDark = theme !== false;
  const [activeTab, setActiveTab] = useState<'Active' | 'Claimed'>('Active');

  const { 
    data: rewards = [], 
    isLoading, 
    refetch, 
    isRefetching 
  } = useRewards(activeTab === 'Active' ? 'active' : 'claimed');
  
  const { data: balanceData } = useRewardBalance();
  const { mutate: claimReward, isPending: isClaiming } = useClaimReward();

  const handleClaim = (id: string) => {
    claimReward(id);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: isDark ? '#111827' : '#FAFAFA' }]}>
      <RewardHeader balance={balanceData?.balance || 0} />
      
      <RewardTabs 
        activeTab={activeTab} 
        onTabChange={setActiveTab} 
      />

      <ScrollView 
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl 
            refreshing={isLoading || isRefetching} 
            onRefresh={refetch} 
            tintColor={isDark ? '#fff' : '#1D9BF0'}
          />
        }
      >
        <RewardPromoBanner />

        {rewards.map((reward) => (
          <RewardCard 
            key={reward.id} 
            reward={reward} 
            onClaim={handleClaim}
            isClaiming={isClaiming}
          />
        ))}
        
        {/* Extra padding at the bottom */}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
});
