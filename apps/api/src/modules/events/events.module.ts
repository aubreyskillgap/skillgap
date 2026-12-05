import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventsGateway } from './events.gateway';
import { PresenceService } from './presence.service';
import { RoomAuthzService } from './room-authz.service';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { requireConfig } from '../../common/utils/require-config';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // CR-03: no fallback. The socket verifier must use the same secret as
        // JwtStrategy, and must fail closed when it is unset.
        secret: requireConfig(config, 'JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  providers: [EventsGateway, PresenceService, RoomAuthzService, WsJwtGuard],
  exports: [EventsGateway, PresenceService, RoomAuthzService],
})
export class EventsModule {}
