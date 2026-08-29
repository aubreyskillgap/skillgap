import { Module } from '@nestjs/common';
import { PresenceService } from '../events/presence.service';
import { BlocksModule } from '../blocks/blocks.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { MediaModule } from '../media/media.module';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [PrismaModule, MediaModule,    EventsModule,
    BlocksModule,
  ],
  providers: [UsersService],
  controllers: [UsersController],
  exports: [UsersService],
})
export class UsersModule {}
