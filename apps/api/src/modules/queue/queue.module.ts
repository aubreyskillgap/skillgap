import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmailProcessor } from './processors/email.processor';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('REDIS_HOST') || 'localhost',
          port: configService.get<number>('REDIS_PORT') || 6379,
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue({
      name: 'email',
    }),
    BullModule.registerQueue({
      name: 'push',
    }),
    BullModule.registerQueue({
      name: 'push-batch',
    }),
    BullModule.registerQueue({
      name: 'push-receipts',
    }),
  ],
  // Registration only. MUST stay [EmailProcessor]: `@nestjs/bullmq` instantiates
  // one Worker per WorkerHost provider, so listing the broadcast processors here
  // AND in BroadcastModule would create duplicate workers on the same queue.
  providers: [EmailProcessor],
  exports: [BullModule],
})
export class QueueModule {}
