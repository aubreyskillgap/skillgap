import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy, RefreshTokenStrategy } from './strategies';
import { ConfigModule } from '@nestjs/config';
import { ActivityModule } from '../activity/activity.module';
import { RolesModule } from '../roles/roles.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { PasswordRecoveryController } from './password-recovery/password-recovery.controller';
import { PasswordRecoveryService } from './password-recovery/password-recovery.service';

import { MediaModule } from '../media/media.module';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [JwtModule.register({}), PassportModule, ConfigModule, ActivityModule, RolesModule, PrismaModule, MediaModule, EventsModule],
  controllers: [AuthController, PasswordRecoveryController],
  providers: [AuthService, JwtStrategy, RefreshTokenStrategy, PasswordRecoveryService],
  exports: [AuthService],
})
export class AuthModule {}
