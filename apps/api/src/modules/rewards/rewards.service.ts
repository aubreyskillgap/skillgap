import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RewardsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get all active reward definitions.
   */
  async getAllRewards() {
    return this.prisma.reward.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get rewards for a specific user, optionally filtered by status.
   */
  async getUserRewards(userId: string, status?: 'active' | 'claimed') {
    // 1. Get all active reward definitions
    const activeDefinitions = await this.prisma.reward.findMany({
      where: { isActive: true },
    });

    // 2. Get user's current progress records
    const userRewards = await this.prisma.userReward.findMany({
      where: { userId },
    });

    // 3. Find missing rewards and initialize them
    const existingRewardIds = new Set(userRewards.map((ur) => ur.rewardId));
    const missingRewards = activeDefinitions.filter((d) => !existingRewardIds.has(d.id));

    if (missingRewards.length > 0) {
      await this.prisma.userReward.createMany({
        data: missingRewards.map((d) => ({
          userId,
          rewardId: d.id,
          progress: 0,
        })),
        skipDuplicates: true,
      });
    }

    // Return the (now complete) user reward records
    return this.prisma.userReward.findMany({
      where: {
        userId,
        ...(status === 'claimed'
          ? { isClaimed: true }
          : status === 'active'
          ? { isClaimed: false }
          : {}),
      },
      include: {
        reward: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  /**
   * Get current user's coin balance.
   */
  async getBalance(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { coinBalance: true },
    });
    return { balance: user?.coinBalance || 0 };
  }

  /**
   * Claim a completed reward and credit coins.
   */
  async claimReward(userId: string, userRewardId: string) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch the user reward and check eligibility
      const userReward = await tx.userReward.findUnique({
        where: { id: userRewardId },
        include: { reward: true },
      });

      if (!userReward || userReward.userId !== userId) {
        throw new NotFoundException('Reward record not found');
      }

      if (userReward.isClaimed) {
        throw new BadRequestException('Reward has already been claimed');
      }

      const isCompleted = userReward.progress >= userReward.reward.total;
      if (!isCompleted) {
        throw new BadRequestException('Reward requirements not yet met');
      }

      // 2. Mark as claimed
      await tx.userReward.update({
        where: { id: userRewardId },
        data: {
          isClaimed: true,
          claimedAt: new Date(),
        },
      });

      // 3. Create a transaction ledger entry
      await tx.rewardTransaction.create({
        data: {
          userId,
          amount: userReward.reward.points,
          reason: 'reward_claim',
          reference: userRewardId,
        },
      });

      // 4. Update user's coin balance
      await tx.user.update({
        where: { id: userId },
        data: {
          coinBalance: {
            increment: userReward.reward.points,
          },
        },
      });

      return {
        success: true,
        pointsAwarded: userReward.reward.points,
      };
    }, { timeout: 15000 });
  }
}
