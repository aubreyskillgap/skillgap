import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { BachsService } from './bachs.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SystemSettingsModule } from '../system-settings/system-settings.module';
import { MailModule } from '../mail/mail.module';

// Phase 2: Gateway implementations
import { BachsGateway } from './gateways/bachs.gateway';
import { PaystackGateway } from './gateways/paystack.gateway';
import { GatewayFactoryService } from './gateway-factory.service';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    SystemSettingsModule,
    MailModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    BachsService,
    // Gateway implementations
    BachsGateway,
    PaystackGateway,
    GatewayFactoryService,
  ],
  exports: [
    PaymentsService,
    BachsService,
    GatewayFactoryService,
  ],
})
export class PaymentsModule {}
