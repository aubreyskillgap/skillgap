import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './services/chat.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { BlocksModule } from '../blocks/blocks.module';

/**
 * `PrismaModule` and `EventsModule` are `@Global()`, so `PrismaService` and
 * `EventsGateway` are injectable without importing them here (PATTERNS
 * correction). Only the two genuinely non-global providers are imported.
 */
@Module({
  imports: [NotificationsModule, BlocksModule],
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
