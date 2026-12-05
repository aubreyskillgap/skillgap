import { Module } from '@nestjs/common';
import { RewardsController } from './rewards.controller';
import { RewardsService } from './rewards.service';
import { RewardProgressService } from './reward-progress.service';

@Module({
  controllers: [RewardsController],
  providers: [RewardsService, RewardProgressService],
  exports: [RewardsService, RewardProgressService],
})
export class RewardsModule {}
