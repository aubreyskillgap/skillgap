import {
  ConflictException,
  ForbiddenException,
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
import { Prisma, PrismaClient } from '@skillgap/prisma';

/**
 * Phase 8 / plan 08-07 — canonical default admin grant (SEC-03).
 *
 * The API login claim is the UNION of direct `user_permissions` and
 * role-derived permissions, but the website `GET /users/me` reads direct rows
 * only. Every admin/super-admin provisioning write path must therefore ensure a
 * DIRECT `view dashboard` grant so the two surfaces agree.
 *
 * The grant is strictly role-scoped: any role outside `admin`/`super admin` is a
 * no-op — the `user` role (and every other role) is NEVER granted
 * `view dashboard` by this default.
 */
export const DEFAULT_ADMIN_PERMISSION = 'view dashboard';

const DEFAULT_ADMIN_ROLES = ['admin', 'super admin'];

/**
 * Phase 8 / H-01 — the authenticated principal that is performing a role
 * assignment. Derived from the JWT payload (`JwtPayload`): `sub` is the
 * caller's user id and `roles` is the caller's role claim set.
 *
 * Optional so trusted in-process callers (provisioning flows, unit/e2e specs
 * that invoke the service directly) keep working; `RolesController` always
 * supplies `req.user` so every HTTP path is authorized.
 */
export interface RoleAssignmentCaller {
  sub?: string;
  roles?: string[];
}

/**
 * Idempotently ensure a direct `view dashboard` grant for `userId` when
 * `roleName` is `admin`/`super admin`. Create-or-fail-closed: a MISSING
 * permission row is upserted (mirroring `seed.ts`) rather than dereferenced, so
 * a null `permission.id` can never throw a raw 500 out of a provisioning path.
 *
 * `client` accepts either the root `PrismaClient` (outside a transaction) or a
 * `Prisma.TransactionClient` (inside one), so the same export is shared by
 * `RolesService`, `AdminInvitesService`, and `DashboardService` with no drift.
 */
export async function ensureDefaultAdminPermission(
  client: PrismaClient | Prisma.TransactionClient,
  userId: string,
  roleName: string,
): Promise<void> {
  if (!DEFAULT_ADMIN_ROLES.includes(roleName?.toLowerCase())) return;

  const permission = await client.permission.upsert({
    where: { name: DEFAULT_ADMIN_PERMISSION },
    update: {},
    create: { name: DEFAULT_ADMIN_PERMISSION },
  });

  await client.userPermission.upsert({
    where: {
      userId_permissionId: { userId, permissionId: permission.id },
    },
    update: {},
    create: { userId, permissionId: permission.id },
  });
}

/**
 * Phase 8 / plan 08-07 follow-up (ME-01) — revoke the auto-granted direct
 * `view dashboard` grant once the user no longer holds an `admin`/`super admin`
 * role.
 *
 * Because the API login claim is the UNION of direct + role-derived grants
 * (HIGH-01), a stale direct grant would keep a demoted/revoked admin authorized
 * for `GET /dashboard/summary` after the role check no longer applies. This is
 * a no-op while the user still holds an admin role, and a no-op when the
 * permission row does not exist.
 *
 * Returns the number of direct grants actually removed (0 on every no-op path).
 * `assignRoleToUser`'s early-return branch uses the count to decide whether a
 * real authorization change occurred and therefore whether live sessions must
 * be invalidated (ME-03).
 */
export async function revokeDefaultAdminPermissionIfNotAdmin(
  client: PrismaClient | Prisma.TransactionClient,
  userId: string,
): Promise<number> {
  const stillAdmin = await client.userRole.findFirst({
    where: { userId, role: { name: { in: DEFAULT_ADMIN_ROLES } } },
    select: { userId: true },
  });
  if (stillAdmin) return 0;

  const permission = await client.permission.findUnique({
    where: { name: DEFAULT_ADMIN_PERMISSION },
  });
  if (!permission) return 0;

  const { count } = await client.userPermission.deleteMany({
    where: { userId, permissionId: permission.id },
  });
  return count;
}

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

  async assignRoleToUser(
    { userId, roleName }: AssignRoleDto,
    caller?: RoleAssignmentCaller,
  ) {
    const normalizedRoleName = roleName?.toLowerCase();

    // H-01 — privilege re-escalation guard.
    //
    // `POST /roles/assign` is gated by an any-of `manage admins`/`manage roles`
    // check (PermissionsGuard), and a demoted seeded super admin can still hold
    // a direct `manage roles` grant (it is sidebar-required, so the ME-04 seed
    // narrowing keeps it). Without this guard that account could simply
    // re-assign itself `super admin` and restore the PermissionsGuard bypass,
    // defeating the demotion.
    //
    // Enforcement lives in the service (not only the controller) so every entry
    // point is covered. Only a caller whose token carries `super admin` may
    // grant an admin-tier role, and a caller may never assign an admin-tier
    // role to their own account.
    if (caller && DEFAULT_ADMIN_ROLES.includes(normalizedRoleName)) {
      const callerIsSuperAdmin = (caller.roles ?? [])
        .map((role) => role?.toLowerCase())
        .includes('super admin');

      if (!callerIsSuperAdmin) {
        throw new ForbiddenException(
          `You do not have permission to assign the '${roleName}' role`,
        );
      }

      if (caller.sub && caller.sub === userId) {
        throw new ForbiddenException(
          'You cannot assign an admin role to your own account',
        );
      }
    }

    // Find the role to be assigned
    const role = await this.prisma.role.findUnique({
      where: { name: normalizedRoleName },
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

    // If user already has this role, return early. This branch is exactly the
    // population the gap names — an existing admin with no direct grant — so we
    // still ensure the default grant (a single idempotent upsert, safe to
    // repeat) before returning.
    const hasRole = user.roles.some(
      (userRole) => userRole.role.name === roleName.toLowerCase(),
    );
    if (hasRole) {
      await this.prisma.$transaction(async (tx) => {
        await ensureDefaultAdminPermission(tx, userId, role.name);
        // ME-01: keep the invariant even on the early-return path — a non-admin
        // role must never leave a stale direct grant behind.
        const revoked = await revokeDefaultAdminPermissionIfNotAdmin(tx, userId);

        // ME-03: a revoke on this path is a real authorization change even
        // though the role set itself did not move, so any live credentials
        // carry a stale (over-granted) claim set. Drop the sessions so the
        // refresh path re-derives a clean claim set from the DB.
        if (revoked > 0) {
          await tx.userSession.deleteMany({ where: { userId } });
        }
      });
      return { message: `User already has the '${roleName}' role` };
    }

    // Replace the role(s) AND ensure the default grant atomically.
    const newRole = await this.prisma.$transaction(async (tx) => {
      // Remove all existing roles
      if (user.roles.length > 0) {
        await tx.userRole.deleteMany({
          where: { userId },
        });
      }

      // Assign the new role
      const created = await tx.userRole.create({
        data: { userId, roleId: role.id },
      });

      // Ensure the direct grant for admin/super admin (role-scoped no-op else).
      await ensureDefaultAdminPermission(tx, userId, role.name);

      // ME-01: drop the auto-granted direct grant when the newly assigned role
      // is not an admin role, so a demoted account does not retain effective
      // dashboard access via a stale direct grant.
      await revokeDefaultAdminPermissionIfNotAdmin(tx, userId);

      // ME-03: the role set was replaced, so every already-issued token carries
      // the previous roles/permissions claim set. Invalidate the sessions so the
      // refresh path re-derives the new claim set from the DB (the live access
      // token itself is bounded by `getTokens`'s 1d `expiresIn`).
      await tx.userSession.deleteMany({ where: { userId } });

      return created;
    });

    // Notify user to refetch their permissions (after the transaction resolves)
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

    // ME-01: delete the role AND revoke the auto-granted direct `view
    // dashboard` grant once the user no longer holds admin/super admin, in the
    // same transaction so the two writes cannot diverge.
    return this.prisma.$transaction(async (tx) => {
      const deleted = await tx.userRole.delete({
        where: {
          userId_roleId: { userId, roleId: role.id },
        },
      });

      await revokeDefaultAdminPermissionIfNotAdmin(tx, userId);

      // ME-03: revoking a role changes the effective claim set; invalidate the
      // live sessions so the refresh path re-derives the reduced permissions
      // from the DB instead of continuing to authorize from the stale token.
      await tx.userSession.deleteMany({ where: { userId } });

      return deleted;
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
