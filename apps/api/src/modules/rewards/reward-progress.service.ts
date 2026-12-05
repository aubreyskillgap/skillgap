import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RewardProgressService {
  constructor(private prisma: PrismaService) {}

  /**
   * Listen for contest settlement events to update win-related rewards.
   */
  @OnEvent('contest.settled')
  async handleContestSettled(payload: { contestId: string; winnerId: string; loserId: string }) {
    const { winnerId, loserId } = payload;

    // 1. Increment wins/progress for the winner
    await this.updateProgress(winnerId, 'contest_win');
    
    // 2. Handle win streaks for the winner
    await this.updateStreak(winnerId, true);

    // 3. Reset streaks for the loser
    await this.updateStreak(loserId, false);
  }

  /**
   * Listen for user registration to handle referral rewards.
   */
  @OnEvent('user.registered')
  async handleUserRegistered(payload: { userId: string; referrerId?: string }) {
    if (payload.referrerId) {
      await this.updateProgress(payload.referrerId, 'referral');
    }
  }

  /**
   * Helper to increment progress for rewards matching a specific trigger.
   */
  private async updateProgress(userId: string, trigger: string) {
    // Find all active rewards for this user matching the trigger
    const userRewards = await this.prisma.userReward.findMany({
      where: {
        userId,
        reward: { trigger, isActive: true },
        isClaimed: false,
      },
      include: { reward: true },
    });

    for (const ur of userRewards) {
      const newProgress = Math.min(ur.progress + 1, ur.reward.total);
      
      const updateData: any = { progress: newProgress };
      if (newProgress >= ur.reward.total && !ur.completedAt) {
        updateData.completedAt = new Date();
      }

      await this.prisma.userReward.update({
        where: { id: ur.id },
        data: updateData,
      });
    }
  }

  /**
   * Helper to handle streak logic (increments on win, resets on loss/dispute).
   */
  private async updateStreak(userId: string, success: boolean) {
    const streakRewards = await this.prisma.userReward.findMany({
      where: {
        userId,
        reward: { trigger: 'win_streak', isActive: true },
        isClaimed: false,
      },
      include: { reward: true },
    });

    for (const ur of streakRewards) {
      const metadata = (ur.metadata as any) || { currentStreak: 0 };
      
      if (success) {
        metadata.currentStreak = (metadata.currentStreak || 0) + 1;
        const newProgress = Math.max(ur.progress, metadata.currentStreak);
        
        const updateData: any = { 
          progress: Math.min(newProgress, ur.reward.total),
          metadata 
        };

        if (updateData.progress >= ur.reward.total && !ur.completedAt) {
          updateData.completedAt = new Date();
        }

        await this.prisma.userReward.update({
          where: { id: ur.id },
          data: updateData,
        });
      } else {
        // Reset current streak on failure
        metadata.currentStreak = 0;
        await this.prisma.userReward.update({
          where: { id: ur.id },
          data: { metadata },
        });
      }
    }
  }
}
