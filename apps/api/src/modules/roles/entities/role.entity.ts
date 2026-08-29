import { Type } from 'class-transformer';
import { PermissionEntity } from 'src/modules/permissions/entities/permission.entity';
import { UserEntity } from 'src/modules/users/entities/user.entity';

export class RoleEntity {
  id: string;
  name: string;
  description?: string;

  constructor(partial: Partial<RoleEntity>) {
    Object.assign(this, partial);
  }
}

export class UserRoleEntity {
  userId: string;
  roleId: string;

  @Type(() => UserEntity)
  user?: UserEntity;

  @Type(() => RoleEntity)
  role?: RoleEntity;

  constructor(partial: Partial<UserRoleEntity>) {
    Object.assign(this, partial);
  }
}

export class RolePermissionEntity {
  roleId: string;
  permissionId: string;

  @Type(() => RoleEntity)
  role?: RoleEntity;

  @Type(() => PermissionEntity)
  permission?: PermissionEntity;

  constructor(partial: Partial<RolePermissionEntity>) {
    Object.assign(this, partial);
  }
}
