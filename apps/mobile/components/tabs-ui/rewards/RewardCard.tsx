import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';
import { IReward } from '@/services/rewards';
import SkIcon from '../../../assets/icons/sk.svg';
import ConfettiIcon from '../../../assets/icons/confetti.svg';

interface RewardCardProps {
  reward: IReward;
  onClaim?: (id: string) => void;
  isClaiming?: boolean;
}

export const RewardCard: React.FC<RewardCardProps> = ({ reward, onClaim, isClaiming }) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  const progressPercent = (reward.progress / reward.total) * 100;
  const showClaimButton = reward.isReady && !reward.isClaimed;

  return (
    <View style={[styles.card, { backgroundColor: isDark ? '#1F2937' : '#FFFFFF' }]}>
      <View style={styles.topRow}>
        <View style={styles.iconContainer}>
          <ConfettiIcon width={36} height={36} />
        </View>

        <View style={styles.mainContent}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: isDark ? '#fff' : '#111827' }]}>{reward.title}</Text>
            <View style={styles.earnBadge}>
               <Text style={styles.earnText}>Earn </Text>
               <Text style={styles.pointsText}>{reward.points}</Text>
               <View style={styles.smallIconCircle}>
                  <SkIcon width={8} height={8} />
               </View>
            </View>
          </View>
          <Text style={styles.description}>{reward.description}</Text>

          <View style={styles.bottomSection}>
            {reward.isClaimed ? (
              <View style={[styles.claimedButton]}>
                <Text style={styles.claimedText}>Claimed {reward.points} SK Coin</Text>
              </View>
            ) : showClaimButton ? (
              <TouchableOpacity 
                style={[styles.claimButton, isClaiming && { opacity: 0.7 }]}
                onPress={() => onClaim?.(reward.id)}
                disabled={isClaiming}
              >
                <Text style={styles.claimButtonText}>{isClaiming ? 'Claiming...' : 'Claim SK Coin'}</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.progressContainer}>
                <View style={[styles.progressBarBg, { backgroundColor: isDark ? '#374151' : '#E7F4FD' }]}>
                  <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                  <View style={styles.progressTextOverlay}>
                    <Text style={[styles.progressText, progressPercent >= 50 && { color: '#FFFFFF' }]}>
                      {reward.progress}/{reward.total}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 8,
    padding: 16,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    gap: 12,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E7F4FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rewardIcon: {
    width: 36,
    height: 36,
    resizeMode: 'contain',
  },
  mainContent: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: '500',
    color: '#020B12'
  },
  earnBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  earnText: {
    fontSize: 10,
    color: '#8F8F8F',
  },
  pointsText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#020B12',
  },
  smallIconCircle: {
    width: 12,
    height: 12,
    borderRadius: 7,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  description: {
    fontSize: 12,
    color: '#8F8F8F',
    lineHeight: 18,
  },
  bottomSection: {
    marginTop: 10,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBarBg: {
    flex: 1,
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#1D9BF0',
    borderRadius: 9,
  },
  progressTextOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#1D9BF0',
  },
  claimButton: {
    backgroundColor: '#1D9BF0',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  claimButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '500',
  },
  claimedButton: {
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E7F4FD',
  },
  claimedText: {
    color: '#1D9BF0',
    fontSize: 10,
    fontWeight: '500',
  },
});
