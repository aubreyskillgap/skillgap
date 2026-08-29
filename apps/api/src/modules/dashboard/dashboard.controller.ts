import { Body, Controller, Delete, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Permissions } from '../permissions/decorators/permissions.decorator';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  // @Permissions('view dashboard')
  getSummary(
    @Query('period') period?: 'weekly' | 'monthly' | 'yearly',
    @Query('year') year?: number,
    @Query('month') month?: number,
    @Query('week') week?: number,
  ) {
    return this.dashboardService.getSummary(period, year, month, week);
  }

  @Get('players')
  @Permissions('manage players')
  getPlayers(@Query() pagination: PaginationDto) {
    return this.dashboardService.getPlayers(pagination);
  }

  @Get('admins')
  @Permissions('manage admins')
  getAdmins(@Query() pagination: PaginationDto) {
    return this.dashboardService.getAdmins(pagination);
  }

  @Get('roles-permissions/summary')
  @Permissions('manage admins', 'manage roles', 'manage permissions')
  getRolesPermissionsSummary() {
    return this.dashboardService.getRolesPermissionsSummary();
  }

  @Get('players/stats')
  @Permissions('manage players')
  getPlayerStats() {
    return this.dashboardService.getPlayerStats();
  }

  @Get('players/:id')
  @Permissions('manage players')
  getPlayerById(@Param('id') id: string) {
    return this.dashboardService.getPlayerById(id);
  }

  @Patch('players/:id/status')
  @Permissions('manage players')
  updatePlayerStatus(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
  ) {
    return this.dashboardService.updatePlayerStatus(id, body.status, body.reason);
  }

  @Patch('admins/:id/status')
  @Permissions('manage admins')
  suspendAdmin(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
    @Req() req: any,
  ) {
    return this.dashboardService.suspendAdmin(id, body.status, body.reason, req.user.sub);
  }

  @Delete('admins/:id')
  @Permissions('manage admins')
  removeAdmin(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.dashboardService.removeAdmin(id, req.user.sub);
  }

  @Get('admins/:id')
  @Permissions('manage admins')
  getAdminById(@Param('id') id: string) {
    return this.dashboardService.getAdminById(id);
  }

  @Patch('admins/:id')
  @Permissions('manage admins')
  updateAdmin(
    @Param('id') id: string,
    @Body() body: { roleName: string; permissionNames: string[]; firstName?: string; lastName?: string; password?: string },
  ) {
    return this.dashboardService.updateAdmin(id, body);
  }
}
