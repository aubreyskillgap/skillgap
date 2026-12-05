import { Type } from 'class-transformer';
import { UserEntity } from 'src/modules/users/entities/user.entity';

export class PermissionEntity {
  id: string;
  name: string;
  description?: string;
  module?: string;

  constructor(partial: Partial<PermissionEntity>) {
    Object.assign(this, partial);
  }
}

export class UserPermissionEntity {
  userId: string;
  permissionId: string;

  @Type(() => PermissionEntity)
  permission?: PermissionEntity;

  @Type(() => UserEntity)
  user?: UserEntity;

  constructor(partial: Partial<UserPermissionEntity>) {
    Object.assign(this, partial);
  }
}
