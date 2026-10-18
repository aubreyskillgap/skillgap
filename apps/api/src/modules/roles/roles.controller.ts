import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Req } from '@nestjs/common';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { RevokeRoleDto } from './dto/revoke-role.dto';
import { ResponseMessage } from 'src/common/decorators/response-message.decorator';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import type { JwtPayload } from '../auth/types';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @Permissions('manage admins', 'manage roles')
  create(@Body() createRoleDto: CreateRoleDto) {
    return this.rolesService.createRole(createRoleDto);
  }

  @ResponseMessage('Role updated')
  @Patch(':id')
  @Permissions('manage admins', 'manage roles')
  update(@Param('id') id: string, @Body() updateRoleDto: UpdateRoleDto) {
    return this.rolesService.updateRole(id, updateRoleDto);
  }

  @ResponseMessage('Role deleted')
  @Delete(':id')
  @Permissions('manage admins', 'manage roles')
  delete(@Param('id') id: string) {
    return this.rolesService.deleteRole(id);
  }

  @Post('assign')
  @Permissions('manage admins', 'manage roles')
  assignRoleToUser(
    @Body() assignRoleDto: AssignRoleDto,
    @Req() req: { user?: JwtPayload },
  ) {
    // H-01: pass the authenticated principal so the service can refuse
    // admin-tier grants from non-super-admin callers.
    return this.rolesService.assignRoleToUser(assignRoleDto, req.user);
  }

  @Post('revoke')
  @Permissions('manage admins', 'manage roles')
  revokeRoleFromUser(@Body() revokeRoleDto: RevokeRoleDto) {
    return this.rolesService.revokeRoleFromUser(revokeRoleDto);
  }

  @Get('user/:userId')
  @Permissions('manage admins', 'manage roles', 'manage users')
  listUserRoles(@Param('userId') userId: string) {
    return this.rolesService.listUserRoles(userId);
  }

  @Get()
  @Permissions('manage admins', 'manage roles')
  findAll(@Query() pagination: PaginationDto) {
    return this.rolesService.getRoles(pagination);
  }
}
