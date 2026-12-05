import { API } from "./api";

export interface IReward {
  id: string;
  title: string;
  description: string;
  points: number;
  progress: number;
  total: number;
  isClaimed: boolean;
  isReady: boolean;
  category: string;
}

export interface IRewardBalance {
  balance: number;
}

export class RewardService {
  static async getAllRewards(): Promise<IReward[]> {
    const response = await API.GET("/rewards/me");
    if (!response.success) return [];
    return response.data.map((ur: any) => this.mapUserReward(ur));
  }

  static async getActiveRewards(): Promise<IReward[]> {
    const response = await API.GET("/rewards/me?status=active");
    if (!response.success) return [];
    return response.data.map((ur: any) => this.mapUserReward(ur));
  }

  static async getClaimedRewards(): Promise<IReward[]> {
    const response = await API.GET("/rewards/me?status=claimed");
    if (!response.success) return [];
    return response.data.map((ur: any) => this.mapUserReward(ur));
  }

  static async getBalance(): Promise<IRewardBalance> {
    const response = await API.GET("/rewards/me/balance");
    return response.data || { balance: 0 };
  }

  static async claimReward(userRewardId: string): Promise<{ success: boolean; pointsAwarded: number }> {
    const response = await API.POST("/rewards/claim", { userRewardId });
    return response;
  }

  private static mapUserReward(ur: any): IReward {
    return {
      id: ur.id,
      title: ur.reward.title,
      description: ur.reward.description,
      points: ur.reward.points,
      progress: ur.progress,
      total: ur.reward.total,
      isClaimed: ur.isClaimed,
      isReady: ur.progress >= ur.reward.total && !ur.isClaimed,
      category: ur.reward.category,
    };
  }
}
