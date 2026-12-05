import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { PermissionEntity } from './entities/permission.entity';
import { paginate } from 'src/common/utils/paginator';
import { AssignPermissionToRoleDto } from './dto/assign-permission-role.dto';
import { RevokePermissionFromRoleDto } from './dto/revoke-permission-role.dto';
import { AssignPermissionToUserDto } from './dto/assign-permission-user.dto';
import { RevokePermissionFromUserDto } from './dto/revoke-permission-user.dto';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPermissions(pagination: PaginationDto) {
    const permissions = await this.prisma.permission.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        module: true,
      },
    });
    const permissionEntities = permissions.map((permission) => new PermissionEntity(permission));

    return paginate(null, permissionEntities, pagination);
  }

  async getUserPermissions(userId: string) {
    const user = await this.prisma.user.findUnique({ 
      where: { id: userId },
      include: { 
        permissions: { include: { permission: true } },
      },
    });
    if (!user) throw new NotFoundException(`User not found`);

    return user?.permissions?.map((p) => p.permission.name) || [];
  }

  async getRolePermissions(roleName: string) {
    const role = await this.prisma.role.findUnique({ where: { name: roleName }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    return role?.permissions?.map((p) => p.permission.name) || [];
  }
  
  async createPermission(createPermissionDto: CreatePermissionDto) {
    const duplicate = await this.prisma.permission.findUnique({
      where: { name: createPermissionDto.name.toLowerCase() },
    });
    if (duplicate)
      throw new ConflictException(
        `Permission '${createPermissionDto.name}' already exists`,
      );

    return this.prisma.$transaction(async (prisma) => {
      const permission = await prisma.permission.create({
        data: { 
          name: createPermissionDto.name.toLowerCase(),
          description: createPermissionDto.description,
          module: createPermissionDto.module,
        },
      });

      // Automatically assign to super admin role if it exists
      const superAdminRole = await prisma.role.findUnique({
        where: { name: 'super admin' },
      });

      if (superAdminRole) {
        await prisma.rolePermission.create({
          data: {
            roleId: superAdminRole.id,
            permissionId: permission.id,
          },
        });
      }

      return permission;
    });
  }

  async updatePermission(id: string, updatePermissionDto: UpdatePermissionDto) {
    const permission = await this.prisma.permission.findUnique({ where: { id } });
    if (!permission) throw new NotFoundException(`Permission not found`);

    return this.prisma.permission.update({
      where: { id },
      data: { 
        name: updatePermissionDto?.name?.toLowerCase(),
        description: updatePermissionDto?.description,
        module: updatePermissionDto?.module,
      },
    });
  }

  async deletePermission(id: string) {
    const permission = await this.prisma.permission.findUnique({ where: { id } });
    if (!permission) throw new NotFoundException(`Permission not found`);

    return this.prisma.$transaction(async (prisma) => {
      // Manually clean up related records to prevent P2003 foreign key constraint errors
      await prisma.rolePermission.deleteMany({ where: { permissionId: id } });
      await prisma.userPermission.deleteMany({ where: { permissionId: id } });

      return prisma.permission.delete({ where: { id } });
    });
  }

  async assignPermissionToRole({roleName, permissionName}: AssignPermissionToRoleDto) {
    const role = await this.prisma.role.findUnique({ where: { name: roleName }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    const permission = await this.prisma.permission.findUnique({
      where: { name: permissionName },
    });
    if (!permission) throw new NotFoundException(`Permission '${permissionName}' not found`);

    const hasPermission = role.permissions.some(
      (rolePermission) => rolePermission.permission.name === permissionName,
    );
    if (hasPermission) {
      throw new ConflictException(`Role already has the '${permissionName}' permission`);
    }

    await this.prisma.rolePermission.create({
      data: { roleId: role.id, permissionId: permission.id },
    });

    return { message: `Permission '${permissionName}' assigned to role '${roleName}'` };
  }

  async assignAllPermissionsToRole(roleName: string) {
    const role = await this.prisma.role.findUnique({ where: { name: roleName }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    const permissions = await this.prisma.permission.findMany();
    if (!permissions) throw new NotFoundException(`Permissions not found`);

    if (role.permissions.length > 0) {
      await this.prisma.rolePermission.deleteMany({
        where: { roleId: role.id },
      });
    }

    await this.prisma.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
    });

    return { message: `All permissions assigned to role '${roleName}'` };
  }

  async revokePermissionFromRole(dto: RevokePermissionFromRoleDto) {
    const role = await this.prisma.role.findUnique({ where: { name: dto.role }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(`Role '${dto.role}' not found`);

    const permission = await this.prisma.permission.findUnique({
      where: { name: dto.permission },
    });
    if (!permission) throw new NotFoundException(`Permission '${dto.permission}' not found`);

    const hasPermission = role.permissions.some(
      (rolePermission) => rolePermission.permission.name === dto.permission,
    );
    if (!hasPermission) {
      throw new NotFoundException(`Role '${dto.role}' does not have the '${dto.permission}' permission`);
    }

    await this.prisma.rolePermission.delete({
      where: {
        roleId_permissionId: { roleId: role.id, permissionId: permission.id },
      },
    });

    return { message: `Permission '${dto.permission}' revoked from role '${dto.role}'` };
  }

  async revokeAllPermissionsFromRole(roleName: string) {
    const role = await this.prisma.role.findUnique({ where: { name: roleName }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(`Role '${roleName}' not found`);

    if (role.permissions.length > 0) {
      await this.prisma.rolePermission.deleteMany({
        where: { roleId: role.id },
      });
    }

    return { message: `All permissions revoked from role '${roleName}'` };
  }

  async assignPermissionToUser(dto: AssignPermissionToUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId }, include: { permissions: { include: { permission: true } } } });
    if (!user) throw new NotFoundException(`User '${dto.userId}' not found`);

    const permission = await this.prisma.permission.findUnique({
      where: { name: dto.permission },
    });
    if (!permission) throw new NotFoundException(`Permission '${dto.permission}' not found`);

    const hasPermission = user.permissions.some(
      (userPermission) => userPermission.permission.name === dto.permission,
    );
    if (hasPermission) {
      throw new ConflictException(`User already has the '${dto.permission}' permission`);
    }

    await this.prisma.userPermission.create({
      data: { userId: user.id, permissionId: permission.id },
    });

    return { message: `Permission '${dto.permission}' assigned to user` };
  }

  async assignAllPermissionsToUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { permissions: { include: { permission: true } } } });
    if (!user) throw new NotFoundException(`User '${userId}' not found`);

    const permissions = await this.prisma.permission.findMany();
    if (!permissions) throw new NotFoundException(`Permissions not found`);

    if (user.permissions.length > 0) {
      await this.prisma.userPermission.deleteMany({
        where: { userId: user.id },
      });
    }

    await this.prisma.userPermission.createMany({
      data: permissions.map((permission) => ({
        userId: user.id,
        permissionId: permission.id,
      })),
    });

    return { message: `All permissions assigned to user` };
  }

  async revokePermissionFromUser(dto: RevokePermissionFromUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId }, include: { permissions: { include: { permission: true } } } });
    if (!user) throw new NotFoundException(`User '${dto.userId}' not found`);

    const permission = await this.prisma.permission.findUnique({
      where: { name: dto.permission },
    });
    if (!permission) throw new NotFoundException(`Permission '${dto.permission}' not found`);

    const hasPermission = user.permissions.some(
      (userPermission) => userPermission.permission.name === dto.permission,
    );
    if (!hasPermission) {
      throw new NotFoundException(`User does not have the '${dto.permission}' permission`);
    }

    await this.prisma.userPermission.delete({
      where: {
        userId_permissionId: { userId: user.id, permissionId: permission.id },
      },
    });

    return { message: `Permission '${dto.permission}' revoked from user` };
  }

  async revokeAllPermissionsFromUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { permissions: { include: { permission: true } } } });
    if (!user) throw new NotFoundException(`User '${userId}' not found`);

    if (user.permissions.length > 0) {
      await this.prisma.userPermission.deleteMany({
        where: { userId: user.id },
      });
    }

    return { message: `All permissions revoked from user` };
  }

  async hasPermission(userId: string, permissionName: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        permissions: { include: { permission: true } },
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
      },
    });

    if (!user) return false;

    // direct user permissions
    const direct = user.permissions.map((up) => up.permission.name);

    // via roles
    const fromRoles = user.roles.flatMap((ur) =>
      ur.role.permissions.map((rp) => rp.permission.name),
    );

    return [...direct, ...fromRoles].includes(permissionName);
  }

  async can(userId: string, permission: string) {
    return this.hasPermission(userId, permission);
  }
}
