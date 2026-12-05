import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './services/chat.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { BlocksModule } from '../blocks/blocks.module';
import { MediaModule } from '../media/media.module';

/**
 * `PrismaModule` and `EventsModule` are `@Global()`, so `PrismaService` and
 * `EventsGateway` are injectable without importing them here (PATTERNS
 * correction). Non-global dependencies are imported explicitly: notifications,
 * blocks, and media (private-chat attachments use `MediaService`).
 */
@Module({
  imports: [NotificationsModule, BlocksModule, MediaModule],
  controllers: [ChatController],
  providers: [ChatService],
  exports: [ChatService],
})
export class ChatModule {}
