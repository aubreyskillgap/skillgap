import { Module } from '@nestjs/common';
import { BroadcastController } from './broadcast.controller';
import { BroadcastService } from './services/broadcast.service';
import { ExpoPushService } from './services/expo-push.service';
import { DispatchBroadcastProcessor } from './processors/dispatch-broadcast.processor';
import { SendBatchProcessor } from './processors/send-batch.processor';
import { CheckReceiptsProcessor } from './processors/check-receipts.processor';

/**
 * Broadcast feature module (NOTF-01). `PrismaModule`/`QueueModule`/`EventsModule`
 * are `@Global()` so nothing needs importing. This is the SINGLE provider home
 * for the broadcast processors — `QueueModule` registers the queues only.
 * `ExpoPushService` is exported so Plan 05-03's `UsersModule` can inject the
 * mockable token validator.
 */
@Module({
  controllers: [BroadcastController],
  providers: [
    BroadcastService,
    ExpoPushService,
    DispatchBroadcastProcessor,
    SendBatchProcessor,
    CheckReceiptsProcessor,
  ],
  exports: [BroadcastService, ExpoPushService],
})
export class BroadcastModule {}
