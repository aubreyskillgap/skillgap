import { Exclude, Expose, Transform } from 'class-transformer';
import { Prisma } from '@skillgap/prisma';
import { UserRoleEntity } from 'src/modules/roles/entities/role.entity';
import { UserPermissionEntity } from 'src/modules/permissions/entities/permission.entity';

export interface IUserPreferences {
  openToContest: boolean;
  darkMode: boolean;
}

export class UserEntity {
  @Exclude()
  password: string;

  @Exclude()
  usernameChangeHistory: Date[];

  @Transform(({ value }) =>
    value?.map((role: UserRoleEntity) => role?.role?.name),
  )
  roles?: UserRoleEntity[];

  @Transform(({ value }) =>
    value?.map(
      (permission: UserPermissionEntity) => permission?.permission?.name,
    ),
  )
  permissions?: UserPermissionEntity[];

  @Transform(({ value }) => value as IUserPreferences)
  preferences?: IUserPreferences | Prisma.JsonValue;

  @Transform(({ value }) => {
    if (!value) return { contests: 0, disputes: 0 };
    return {
      contests: value.contestParticipations ?? 0,
      disputes: (value.hostedDisputes ?? 0) + (value.opponentDisputes ?? 0),
    };
  })
  _count?: {
    contests?: number;
    disputes?: number;
    contestParticipations?: number;
    hostedDisputes?: number;
    opponentDisputes?: number;
  };

  // CHAT-02 / D-16: profile-detail-only, additive. Assigned by the service via
  // `{ ...user, lastGame }`; exposed by the default exposeAll strategy so it
  // survives ClassSerializerInterceptor without altering existing fields.
  @Expose()
  lastGame?: {
    contestId: string;
    categoryName: string | null;
    opponentUsername: string | null;
    state: string;
    outcome?: 'won' | 'lost';
    viewable: boolean;
  } | null;

  // Flat social-handle columns from the User model. Declared so the additive
  // `socials` getter below can read them with a real type (Object.assign in the
  // constructor populates them at runtime). Kept exposed (default `exposeAll`
  // strategy) so already-shipped builds that read the flat shape keep working.
  twitter?: string | null;

  // Phase 7 / D-09: `User.country` is stored as ISO. Declared so read-edge
  // services can override it with the display name via `{ ...user, country }`
  // (see `UsersService.getUserById`); populated verbatim by Object.assign.
  country?: string | null;

  tikTok?: string | null;

  instagram?: string | null;

  youtube?: string | null;

  facebook?: string | null;

  @Expose()
  get socials() {
    return {
      twitter: this.twitter ?? null,
      instagram: this.instagram ?? null,
      tikTok: this.tikTok ?? null,
      youtube: this.youtube ?? null,
      facebook: this.facebook ?? null,
    };
  }

  @Expose()
  get usernameUpdateStatus() {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const history = this.usernameChangeHistory || [];
    const recentChanges = history.filter((date) => new Date(date) > oneYearAgo);

    const updatesRemaining = Math.max(0, 2 - recentChanges.length);
    let nextAvailableAt: Date | null = null;

    if (updatesRemaining === 0 && recentChanges.length > 0) {
      const sortedChanges = [...recentChanges].sort(
        (a, b) => new Date(a).getTime() - new Date(b).getTime(),
      );
      const oldestChange = new Date(sortedChanges[0]);
      nextAvailableAt = new Date(oldestChange);
      nextAvailableAt.setFullYear(nextAvailableAt.getFullYear() + 1);
    }

    return {
      updatesRemaining,
      nextAvailableAt,
    };
  }

  constructor(partial: Partial<UserEntity>) {
    Object.assign(this, partial);
  }
}
