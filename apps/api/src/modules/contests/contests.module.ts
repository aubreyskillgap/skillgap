import { Module } from '@nestjs/common';
import { ContestsController } from './contests.controller';
import { ContestChatController } from './controllers/contest-chat.controller';
import { ContestsService } from './contests.service';
import { ContestChatService } from './services/contest-chat.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { VotingService } from './services/voting.service';
import { VotingSchedulerService } from './services/voting-scheduler.service';
import { ScheduleModule } from '@nestjs/schedule';
import { DisputesModule } from '../disputes/disputes.module';
import { MediaModule } from '../media/media.module';
import { EventsModule } from '../events/events.module';
import { BlocksModule } from '../blocks/blocks.module';
import { SystemSettingsModule } from '../system-settings/system-settings.module';

@Module({
  imports: [PrismaModule, NotificationsModule, DisputesModule, MediaModule, EventsModule, BlocksModule, ScheduleModule.forRoot(), SystemSettingsModule],
  controllers: [ContestsController, ContestChatController],
  providers: [ContestsService, ContestChatService, VotingService, VotingSchedulerService],
  exports: [ContestsService, ContestChatService, VotingService],
})
export class ContestsModule {}
