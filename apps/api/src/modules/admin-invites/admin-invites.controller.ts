import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { AdminInvitesService } from './admin-invites.service';
import { CreateAdminInviteDto, CompleteAdminInviteDto } from './dto';
import { Public } from 'src/common/decorators/public.decorator';
import { Permissions } from '../permissions/decorators/permissions.decorator';

@Controller('admin-invites')
export class AdminInvitesController {
  constructor(private readonly adminInvitesService: AdminInvitesService) {}

  @Post()
  @Permissions('manage admins')
  createInvite(@Body() dto: CreateAdminInviteDto) {
    return this.adminInvitesService.createInvite(dto);
  }

  @Public()
  @Get(':token/validate')
  validateToken(@Param('token') token: string) {
    return this.adminInvitesService.validateToken(token);
  }

  @Public()
  @Post(':token/complete')
  completeInvite(
    @Param('token') token: string,
    @Body() dto: CompleteAdminInviteDto
  ) {
    return this.adminInvitesService.completeInvite(token, dto);
  }
}
