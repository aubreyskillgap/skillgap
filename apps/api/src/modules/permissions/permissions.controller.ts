import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { PermissionsService } from './permissions.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { Query } from '@nestjs/common';
import { ResponseMessage } from 'src/common/decorators/response-message.decorator';
import { AssignPermissionToRoleDto } from './dto/assign-permission-role.dto';
import { RevokePermissionFromRoleDto } from './dto/revoke-permission-role.dto';
import { AssignPermissionToUserDto } from './dto/assign-permission-user.dto';
import { RevokePermissionFromUserDto } from './dto/revoke-permission-user.dto';
import { Permissions } from './decorators/permissions.decorator';

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Post()
  @Permissions('manage admins', 'manage permissions')
  create(@Body() createPermissionDto: CreatePermissionDto) {
    return this.permissionsService.createPermission(createPermissionDto);
  }

  @Get()
  @Permissions('manage admins', 'manage permissions')
  findAll(@Query() pagination: PaginationDto) {
    return this.permissionsService.getPermissions(pagination);
  }

  @ResponseMessage('Permission updated')
  @Patch(':id')
  @Permissions('manage admins', 'manage permissions')
  update(@Param('id') id: string, @Body() updatePermissionDto: UpdatePermissionDto) {
    return this.permissionsService.updatePermission(id, updatePermissionDto);
  }

  @ResponseMessage('Permission deleted')
  @Delete(':id')
  @Permissions('manage admins', 'manage permissions')
  remove(@Param('id') id: string) {
    return this.permissionsService.deletePermission(id);
  }

  @Post('assign/role')
  @Permissions('manage admins', 'manage roles', 'manage permissions')
  assignPermissionToRole(@Body() assignPermissionToRoleDto: AssignPermissionToRoleDto) {
    return this.permissionsService.assignPermissionToRole(assignPermissionToRoleDto);
  }

  @Post('assign/role/all')
  @Permissions('manage admins', 'manage roles', 'manage permissions')
  assignAllPermissionsToRole(@Body() { role }: { role: string }) {
    return this.permissionsService.assignAllPermissionsToRole(role);
  }

  @Post('revoke/role')
  @Permissions('manage admins', 'manage roles', 'manage permissions')
  revokePermissionFromRole(@Body() revokePermissionFromRoleDto: RevokePermissionFromRoleDto) {
    return this.permissionsService.revokePermissionFromRole(revokePermissionFromRoleDto);
  }

  @Post('revoke/role/all')
  @Permissions('manage admins', 'manage roles', 'manage permissions')
  revokeAllPermissionsFromRole(@Body() { role }: { role: string }) {
    return this.permissionsService.revokeAllPermissionsFromRole(role);
  }

  @Get('users/:userId')
  @Permissions('manage admins', 'manage permissions', 'manage users')
  getUserPermissions(@Param('userId') userId: string) {
    return this.permissionsService.getUserPermissions(userId);
  }

  @Get('roles/:role')
  @Permissions('manage admins', 'manage permissions', 'manage roles')
  getRolePermissions(@Param('role') role: string) {
    return this.permissionsService.getRolePermissions(role);
  }

  @Post('assign/user')
  @Permissions('manage admins', 'manage permissions', 'manage users')
  assignPermissionToUser(@Body() assignPermissionToUserDto: AssignPermissionToUserDto) {
    return this.permissionsService.assignPermissionToUser(assignPermissionToUserDto);
  }

  @Post('assign/user/all')
  @Permissions('manage admins', 'manage permissions', 'manage users')
  assignAllPermissionsToUser(@Body() { userId }: { userId: string }) {
    return this.permissionsService.assignAllPermissionsToUser(userId);
  }

  @Post('revoke/user')
  @Permissions('manage admins', 'manage permissions', 'manage users')
  revokePermissionFromUser(@Body() revokePermissionFromUserDto: RevokePermissionFromUserDto) {
    return this.permissionsService.revokePermissionFromUser(revokePermissionFromUserDto);
  }

  @Post('revoke/user/all')
  @Permissions('manage admins', 'manage permissions', 'manage users')
  revokeAllPermissionsFromUser(@Body() { userId }: { userId: string }) {
    return this.permissionsService.revokeAllPermissionsFromUser(userId);
  }
}
