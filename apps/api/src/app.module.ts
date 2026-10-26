import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ActivityModule } from './modules/activity/activity.module';
import { RolesModule } from './modules/roles/roles.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { RolesGuard } from './modules/roles/guards/roles.guard';
import { PermissionsGuard } from './modules/permissions/guards/permissions.guard';
import { JwtAuthGuard } from './modules/auth/guards';
import { RegionGuard } from './common/guards/region.guard';
import { MaintenanceInterceptor } from './common/interceptors/maintenance.interceptor';
import { ContestsModule } from './modules/contests/contests.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { EarningsModule } from './modules/earnings/earnings.module';
import { DonorsModule } from './modules/donors/donors.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { MailModule } from './modules/mail/mail.module';
import { QueueModule } from './modules/queue/queue.module';
import { GlobalCacheModule } from './common/cache/cache.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { EventsModule } from './modules/events/events.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { RewardsModule } from './modules/rewards/rewards.module';
import { BlocksModule } from './modules/blocks/blocks.module';
import { AdminInvitesModule } from './modules/admin-invites/admin-invites.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { AppVersionModule } from './modules/app-version/app-version.module';
import { ChatModule } from './modules/chat/chat.module';
import { BroadcastModule } from './modules/broadcast/broadcast.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'], // Check local first, then root workspace
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('THROTTLE_TTL') || 60000,
          limit: config.get<number>('THROTTLE_LIMIT') || 100,
        },
      ],
    }),
    GlobalCacheModule,
    PrismaModule,
    QueueModule,
    MailModule,
    AuthModule,
    UsersModule,
    ActivityModule,
    RolesModule,
    PermissionsModule,
    ContestsModule,
    PaymentsModule,
    NotificationsModule,
    DisputesModule,
    EarningsModule,
    DonorsModule,
    TransactionsModule,
    CategoriesModule,
    EventsModule,
    EventEmitterModule.forRoot(),
    RewardsModule,
    BlocksModule,
    AdminInvitesModule,
    DashboardModule,
    SystemSettingsModule,
    AppVersionModule,
    ChatModule,
    BroadcastModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Phase 7 / D-05 — opt-in region gate. After auth/permission (req.user populated),
    // before throttling so region denials short-circuit ahead of the rate limiter.
    { provide: APP_GUARD, useClass: RegionGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: MaintenanceInterceptor },
  ],
})
export class AppModule {}
