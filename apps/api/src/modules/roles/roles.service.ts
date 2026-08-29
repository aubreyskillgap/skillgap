import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { RoleEntity } from './entities/role.entity';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { paginate } from 'src/common/utils/paginator';
import { AssignRoleDto } from './dto/assign-role.dto';
import { RevokeRoleDto } from './dto/revoke-role.dto';
import { EventsGateway } from '../events/events.gateway';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async createRole(createRoleDto: CreateRoleDto) {
    const duplicate = await this.prisma.role.findUnique({
      where: { name: createRoleDto.name.toLowerCase() },
    });
    if (duplicate)
      throw new ConflictException(
        `Role '${createRoleDto.name}' already exists`,
      );

    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          name: createRoleDto.name.toLowerCase(),
          description: createRoleDto.description,
        },
      });

      if (createRoleDto.permissions && createRoleDto.permissions.length > 0) {
        const permissions = await tx.permission.findMany({
          where: { name: { in: createRoleDto.permissions.map(p => p.toLowerCase()) } },
        });

        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        });
      }

      return role;
    });
  }

  async updateRole(id: string, updateRoleDto: UpdateRoleDto) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) throw new NotFoundException(`Role not found`);

    // System role protection
    const protectedRoles = ['admin', 'super admin', 'user'];
    if (protectedRoles.includes(role.name) && updateRoleDto.name && updateRoleDto.name.toLowerCase() !== role.name) {
      throw new ConflictException(`Cannot rename protected system role '${role.name}'`);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedRole = await tx.role.update({
        where: { id },
        data: {
          name: updateRoleDto.name?.toLowerCase(),
          description: updateRoleDto.description,
        },
      });

      if (updateRoleDto.permissions) {
        // Sync permissions
        const targetPermissionNames = updateRoleDto.permissions.map(p => p.toLowerCase());
        const targetPermissions = await tx.permission.findMany({
          where: { name: { in: targetPermissionNames } },
        });

        const currentPermissionIds = role.permissions.map(rp => rp.permissionId);
        const targetPermissionIds = targetPermissions.map(p => p.id);

        const toAdd = targetPermissionIds.filter(id => !currentPermissionIds.includes(id));
        const toRemove = currentPermissionIds.filter(id => !targetPermissionIds.includes(id));

        if (toRemove.length > 0) {
          await tx.rolePermission.deleteMany({
            where: {
              roleId: id,
              permissionId: { in: toRemove },
            },
          });
        }

        if (toAdd.length > 0) {
          await tx.rolePermission.createMany({
            data: toAdd.map(pId => ({
              roleId: id,
              permissionId: pId,
            })),
          });
        }
      }

      return updatedRole;
    });

    // Emit websocket events to all users with this role to invalidate their cached permissions
    if (updateRoleDto.permissions && updateRoleDto.permissions.length > 0) {
      const userRoles = await this.prisma.userRole.findMany({
        where: { roleId: id },
        select: { userId: true },
      });
      
      for (const ur of userRoles) {
        this.eventsGateway.emitToUser(ur.userId, 'permissions:changed', { roleId: id });
      }
    }
    
    return result;
  }

  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException(`Role not found`);

    // System role protection
    const protectedRoles = ['admin', 'super admin', 'user'];
    if (protectedRoles.includes(role.name)) {
      throw new ConflictException(`Cannot delete protected system role '${role.name}'`);
    }

    return await this.prisma.$transaction(async (tx) => {
      // Delete permission links
      await tx.rolePermission.deleteMany({
        where: { roleId: id },
      });

      // Delete admin invites referencing this role
      // Note: references role by name
      await tx.adminInvite.deleteMany({
        where: { roleName: role.name },
      });

      // Finally delete the role
      return await tx.role.delete({ where: { id } });
    });
  }

  async assignRoleToUser({ userId, roleName }: AssignRoleDto) {
    // Find the role to be assigned
    const role = await this.prisma.role.findUnique({
      where: { name: roleName.toLowerCase() },
    });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    // Check if user exists and get their current roles
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`We could not find a user with this id`);
    }

    // If user already has this role, return early
    const hasRole = user.roles.some(
      (userRole) => userRole.role.name === roleName.toLowerCase(),
    );
    if (hasRole) {
      return { message: `User already has the '${roleName}' role` };
    }

    // Remove all existing roles
    if (user.roles.length > 0) {
      await this.prisma.userRole.deleteMany({
        where: { userId },
      });
    }

    // Assign the new role
    const newRole = await this.prisma.userRole.create({
      data: { userId, roleId: role.id },
    });

    // Notify user to refetch their permissions
    this.eventsGateway.emitToUser(userId, 'permissions:changed', { action: 'assigned', role: roleName });
    
    return newRole;
  }

  async revokeRoleFromUser({ userId, roleName }: RevokeRoleDto) {
    const role = await this.prisma.role.findUnique({
      where: { name: roleName.toLowerCase() },
    });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user)
      throw new NotFoundException(`We could not find a user with this id`);

    const userRole = await this.prisma.userRole.findUnique({
      where: { userId_roleId: { userId, roleId: role.id } },
    });
    if (!userRole)
      throw new NotFoundException(
        `This user does not have the role '${roleName}'`,
      );

    return this.prisma.userRole.delete({
      where: {
        userId_roleId: { userId, roleId: role.id },
      },
    });
  }

  async listUserRoles(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    return user?.roles.map((ur) => ur.role.name) ?? [];
  }

  async getRoles(pagination: PaginationDto) {
    const roles = await this.prisma.role.findMany({
      where: {
        name: { not: 'user' },
      },
      include: {
        _count: {
          select: { users: true },
        },
        permissions: {
          include: {
            permission: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    const roleEntities = roles.map((role) => ({
      ...new RoleEntity(role),
      userCount: role._count.users,
      permissions: role.permissions.map((p) => p.permission.name),
    }));

    return paginate(null, roleEntities, pagination);
  }

  async hasRole(userId: string, roleName: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });

    if (!user) return false;
    return user.roles.some((ur) => ur.role.name === roleName);
  }
}
