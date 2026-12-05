import { Controller, Get, Post, Body, UseGuards, Request, Query } from '@nestjs/common';
import { RewardsService } from './rewards.service';
import { JwtAuthGuard } from '../auth/guards';
import { ClaimRewardDto, RewardStatus } from './dto';

@Controller('rewards')
@UseGuards(JwtAuthGuard)
export class RewardsController {
  constructor(private readonly rewardsService: RewardsService) {}

  @Get()
  getAllRewards() {
    return this.rewardsService.getAllRewards();
  }

  @Get('me')
  getUserRewards(
    @Request() req,
    @Query('status') status?: 'active' | 'claimed',
  ) {
    return this.rewardsService.getUserRewards(req.user.sub, status);
  }

  @Get('me/balance')
  getBalance(@Request() req) {
    return this.rewardsService.getBalance(req.user.sub);
  }

  @Post('claim')
  claimReward(@Request() req, @Body() dto: ClaimRewardDto) {
    return this.rewardsService.claimReward(req.user.sub, dto.userRewardId);
  }
}
