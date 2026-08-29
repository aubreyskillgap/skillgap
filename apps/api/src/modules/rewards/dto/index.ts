import { IsString, IsUUID, IsOptional, IsEnum } from 'class-validator';

export class ClaimRewardDto {
  @IsUUID()
  userRewardId: string;
}

export enum RewardStatus {
  ACTIVE = 'active',
  CLAIMED = 'claimed',
}
