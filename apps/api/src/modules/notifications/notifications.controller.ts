import { Controller, Get, Post, Delete, Param, UseGuards, Request, Patch, Query } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards';
import { Roles } from '../roles/decorators/roles.decorator';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async findAll(
    @Request() req,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.findAll(req.user.sub, {
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 20,
    });
  }

  // WR-07: this returns every notification for every user, and notification
  // bodies carry transaction amounts, references and dispute detail. It was
  // gated by authentication only, so any registered user could read the whole
  // stream. Restrict it to admins (RolesGuard also exempts `super admin`).
  @Get('all')
  @Roles('admin', 'super admin')
  findAllGlobal() {
    return this.notificationsService.findAllGlobal();
  }

  // WR-07: scope the mutation to the caller. `:id` was accepted with no
  // ownership check, so a stranger could mark-read or delete another user's
  // notification (IDOR).
  @Patch(':id/read')
  markAsRead(@Request() req, @Param('id') id: string) {
    return this.notificationsService.markAsRead(id, req.user.sub);
  }

  @Delete(':id')
  remove(@Request() req, @Param('id') id: string) {
    return this.notificationsService.remove(id, req.user.sub);
  }
}
