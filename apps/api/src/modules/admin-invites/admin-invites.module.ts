import { Module } from '@nestjs/common';
import { AdminInvitesService } from './admin-invites.service';
import { AdminInvitesController } from './admin-invites.controller';
import { MailModule } from '../mail/mail.module';
import { AuthModule } from '../auth/auth.module';
import { RolesModule } from '../roles/roles.module';
import { PermissionsModule } from '../permissions/permissions.module';

@Module({
  imports: [
    MailModule,
    AuthModule,
    RolesModule,
    PermissionsModule,
  ],
  controllers: [AdminInvitesController],
  providers: [AdminInvitesService],
})
export class AdminInvitesModule {}
