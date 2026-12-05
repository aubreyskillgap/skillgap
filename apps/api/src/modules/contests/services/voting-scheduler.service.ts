import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../prisma/prisma.service';
import { VotingService } from './voting.service';

@Injectable()
export class VotingSchedulerService {
  private readonly logger = new Logger(VotingSchedulerService.name);

  constructor(
    private prisma: PrismaService,
    private votingService: VotingService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleVotingTimeouts() {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    const expiredContests = await this.prisma.contest.findMany({
      where: {
        state: 'voting',
        votingStartedAt: {
          lt: thirtyMinutesAgo,
        },
      },
      include: {
        votes: true,
        participants: true,
        teams: {
          include: {
            participants: true,
          },
        },
      },
    });

    if (expiredContests.length > 0) {
      this.logger.log(`Processing ${expiredContests.length} expired voting windows...`);
      
      for (const contest of expiredContests) {
        try {
          await this.votingService.handleVotingTimeout(contest);
          this.logger.log(`Processed timeout for contest ${contest.id}`);
        } catch (error) {
          this.logger.error(`Failed to process timeout for contest ${contest.id}: ${error.message}`);
        }
      }
    }
  }
}
