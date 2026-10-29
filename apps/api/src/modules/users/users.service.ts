import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { UserEntity } from './entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { DirectoryQueryDto } from './dto/directory-query.dto';
import {
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
} from './types/directory-cursor';
import { MediaService } from '../media/media.service';
import { BlocksService } from '../blocks/blocks.service';
import { PresenceService } from '../events/presence.service';
import { ExpoPushService } from '../broadcast/services/expo-push.service';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { isoToCountryName } from 'src/common/utils/country';
import { countableContestParticipationWhere } from 'src/common/utils/contest-count';
import { Multer } from 'multer';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly blocksService: BlocksService,
    private readonly presenceService: PresenceService,
    private readonly expoPushService: ExpoPushService,
  ) {}

  /**
   * CHAT-02 / D-16: the most recent contest the owner hosted or accepted into
   * (any state), shaped for the profile detail response. Never added to
   * directory/leaderboard rows (Phase 3 D-15). `viewable` is derived from the
   * viewer (`currentUserId`, falling back to the owner for `getMe`) so a contest
   * the viewer has hidden is not surfaced as tappable.
   */
  private async getLastGame(ownerId: string, currentUserId?: string) {
    const lastGame = await this.prisma.contest.findFirst({
      where: {
        OR: [
          { hostId: ownerId },
          { participants: { some: { userId: ownerId, status: 'accepted' } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        category: { select: { name: true } },
        host: { select: { username: true } },
        opponent: { select: { username: true } },
        teams: {
          select: {
            id: true,
            captainId: true,
            participants: { select: { userId: true } },
          },
        },
      },
    });

    if (!lastGame) return null;

    const opponentUsername =
      ownerId === lastGame.hostId
        ? (lastGame.opponent?.username ?? null)
        : (lastGame.host?.username ?? null);

    // Team contests settle on `winnerTeamId` with `winnerId` null (review LOW):
    // derive membership so a settled team contest is never 'lost' for every
    // member; omit `outcome` when the winner cannot be determined.
    let outcome: 'won' | 'lost' | undefined;
    if (lastGame.settled && lastGame.winnerId) {
      outcome = lastGame.winnerId === ownerId ? 'won' : 'lost';
    } else if (lastGame.settled && lastGame.winnerTeamId) {
      const winningTeam = lastGame.teams.find(
        (team) => team.id === lastGame.winnerTeamId,
      );
      if (winningTeam) {
        const onWinningTeam =
          winningTeam.captainId === ownerId ||
          winningTeam.participants.some((p) => p.userId === ownerId);
        outcome = onWinningTeam ? 'won' : 'lost';
      }
    }

    const viewerId = currentUserId ?? ownerId;

    return {
      contestId: lastGame.id,
      categoryName: lastGame.category?.name ?? null,
      opponentUsername,
      state: lastGame.state,
      ...(outcome ? { outcome } : {}),
      viewable: !(lastGame.hiddenBy ?? []).includes(viewerId),
    };
  }

  async getUserById(id: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: true } },
        permissions: { include: { permission: true } },
        blocksSent: true,
        blocksReceived: true,
        _count: {
          select: {
            // Only contests that actually started/settled count on the profile
            // (`No. of Contest`). Pending/open contests must not inflate it.
            contestParticipations: {
              where: countableContestParticipationWhere(),
            },
            hostedDisputes: true,
            opponentDisputes: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (currentUserId && currentUserId !== id) {
      const isBlocked =
        user.blocksSent.some((b) => b.blockedId === currentUserId) ||
        user.blocksReceived.some((b) => b.blockerId === currentUserId);

      if (isBlocked) {
        throw new ForbiddenException('User is blocked');
      }
    }

    const lastGame = await this.getLastGame(id, currentUserId);

    // D-09 display-only mapping: `User.country` is now stored ISO, so render the
    // canonical display name at this read edge (backs `/users/me` and
    // `/users/:id`) without changing the stored value.
    return new UserEntity({
      ...user,
      country: isoToCountryName(user.country) ?? user.country,
      lastGame,
    });
  }

  async getAllUsers(pagination: PaginationDto, currentUserId?: string) {
    const { page = 1, perPage = 10, search } = pagination;
    const skip = (page - 1) * perPage;

    const blockedUserIds = currentUserId
      ? await this.blocksService.getMutualBlockIds(currentUserId)
      : [];

    const where: any = {
      deletedAt: null,
      roles: {
        none: {
          role: {
            name: { not: 'user' },
          },
        },
        some: {
          role: {
            name: 'user',
          },
        },
      },
    };

    const excludedIds: string[] = [];
    if (currentUserId) {
      excludedIds.push(currentUserId);
    }
    if (blockedUserIds.length > 0) {
      excludedIds.push(...blockedUserIds);
    }

    if (excludedIds.length > 0) {
      where.id = { notIn: excludedIds };
    }

    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { firstname: { contains: search, mode: 'insensitive' } },
        { lastname: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: perPage,
        include: { roles: { include: { role: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      // D-09 display-only mapping (list read edge): `User.country` is stored ISO,
      // so render the canonical display name here too — mirroring getUserById /
      // getUserByUsername — instead of leaking the raw code to admin clients.
      data: users.map(
        (user) =>
          new UserEntity({
            ...user,
            country: isoToCountryName(user.country) ?? user.country,
          }),
      ),
      meta: {
        currentPage: page,
        totalPages: Math.ceil(total / perPage),
        totalItems: total,
        hasNextPage: page * perPage < total,
        hasPrevPage: page > 1,
      },
    };
  }

  async getUserByUsername(username: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: {
        roles: { include: { role: true } },
        blocksSent: true,
        blocksReceived: true,
        _count: {
          select: {
            // Same contract as getUserById: `No. of Contest` counts only
            // started/settled contests, never pending/open ones.
            contestParticipations: {
              where: countableContestParticipationWhere(),
            },
            hostedDisputes: true,
            opponentDisputes: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (currentUserId && currentUserId !== user.id) {
      const isBlocked =
        user.blocksSent.some((b) => b.blockedId === currentUserId) ||
        user.blocksReceived.some((b) => b.blockerId === currentUserId);

      if (isBlocked) {
        throw new ForbiddenException('User is blocked');
      }
    }

    const lastGame = await this.getLastGame(user.id, currentUserId);

    // D-09 display-only mapping (public profile read edge) — see getUserById.
    return new UserEntity({
      ...user,
      country: isoToCountryName(user.country) ?? user.country,
      lastGame,
    });
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    files?: {
      profilePhoto?: Express.Multer.File[];
      backgroundPhoto?: Express.Multer.File[];
    },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updateData: any = { ...dto };

    // Check username uniqueness and change limit if changing
    if (dto.username && dto.username !== user.username) {
      const existing = await this.prisma.user.findFirst({
        where: { username: dto.username },
      });
      if (existing) throw new ConflictException('Username already exists');

      // Check username change limit (max 2 per year)
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

      const history = user.usernameChangeHistory || [];
      const recentChanges = history.filter(
        (date) => new Date(date) > oneYearAgo,
      );

      if (recentChanges.length >= 2) {
        throw new BadRequestException(
          'You can only change your username twice per year.',
        );
      }

      // Update change history
      updateData.usernameChangeHistory = [...history, new Date()];
    }

    let newProfilePublicId = null;
    let newBackgroundPublicId = null;

    // Handle profile photo upload
    if (files?.profilePhoto?.[0]) {
      const result = await this.mediaService.uploadImage(
        files.profilePhoto[0].buffer,
        'profile',
      );
      updateData.image = result.secure_url;
      newProfilePublicId = result.public_id;
    }

    // Handle background photo upload
    if (files?.backgroundPhoto?.[0]) {
      const result = await this.mediaService.uploadImage(
        files.backgroundPhoto[0].buffer,
        'background',
      );
      updateData.backgroundImage = result.secure_url;
      newBackgroundPublicId = result.public_id;
    }

    try {
      const updatedUser = await this.prisma.user.update({
        where: { id: userId },
        data: updateData,
        include: {
          roles: { include: { role: true } },
          _count: {
            select: {
              contestParticipations: {
                where: countableContestParticipationWhere(),
              },
              hostedDisputes: true,
              opponentDisputes: true,
            },
          },
        },
      });

      // Cleanup OLD images only after successful update
      if (newProfilePublicId && user.image) {
        const publicId = this.mediaService.extractPublicId(user.image);
        if (publicId) await this.mediaService.deleteImage(publicId);
      }

      if (newBackgroundPublicId && user.backgroundImage) {
        const publicId = this.mediaService.extractPublicId(
          user.backgroundImage,
        );
        if (publicId) await this.mediaService.deleteImage(publicId);
      }

      return new UserEntity(updatedUser);
    } catch (error) {
      // Cleanup NEW images if update fails
      if (newProfilePublicId) {
        await this.mediaService.deleteImage(newProfilePublicId);
      }
      if (newBackgroundPublicId) {
        await this.mediaService.deleteImage(newBackgroundPublicId);
      }
      throw error;
    }
  }

  async deleteUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Clean up images
    if (user.image) {
      const publicId = this.mediaService.extractPublicId(user.image);
      if (publicId) await this.mediaService.deleteImage(publicId);
    }
    if (user.backgroundImage) {
      const publicId = this.mediaService.extractPublicId(user.backgroundImage);
      if (publicId) await this.mediaService.deleteImage(publicId);
    }

    await this.prisma.user.delete({ where: { id: userId } });
    return { message: 'User deleted successfully' };
  }

  /**
   * Soft-delete the authenticated user's own account.
   * Uses a transaction to: mark user as deleted, anonymize email,
   * clear sessions/roles/permissions, and clean up images.
   * This avoids foreign key constraint errors from a hard delete.
   */
  async softDeleteSelf(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.deletedAt)
      throw new BadRequestException('Account is already deleted');

    // Clean up Cloudinary images (best-effort, outside transaction)
    if (user.image) {
      const publicId = this.mediaService.extractPublicId(user.image);
      if (publicId)
        await this.mediaService.deleteImage(publicId).catch(() => {});
    }
    if (user.backgroundImage) {
      const publicId = this.mediaService.extractPublicId(user.backgroundImage);
      if (publicId)
        await this.mediaService.deleteImage(publicId).catch(() => {});
    }

    const timestamp = Date.now();

    await this.prisma.$transaction(
      async (tx) => {
        // Soft-delete: set deletedAt, anonymize email/username, clear sensitive fields
        await tx.user.update({
          where: { id: userId },
          data: {
            deletedAt: new Date(),
            email: `deleted_${timestamp}_${user.email}`,
            username: user.username
              ? `deleted_${timestamp}_${user.username}`
              : null,
            phone: user.phone ? `deleted_${timestamp}_${user.phone}` : null,
            status: null,
            image: null,
            backgroundImage: null,
            bio: null,
            expoPushToken: null,
          },
        });

        // Remove roles and permissions
        await tx.userRole.deleteMany({ where: { userId } });
        await tx.userPermission.deleteMany({ where: { userId } });

        // Kill all active sessions
        await tx.userSession.deleteMany({ where: { userId } });
      },
      { maxWait: 5000, timeout: 15000 },
    );

    return { message: 'Account deleted successfully' };
  }

  async getLeaderboard(pagination: PaginationDto) {
    const { page = 1, perPage = 20 } = pagination;
    const skip = (page - 1) * perPage;

    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        roles: {
          none: {
            role: {
              name: { not: 'user' },
            },
          },
          some: {
            role: {
              name: 'user',
            },
          },
        },
      },
      skip,
      take: perPage,
      orderBy: { wins: 'desc' },
      select: {
        id: true,
        username: true,
        firstname: true,
        lastname: true,
        image: true,
        wins: true,
        losses: true,
      },
    });

    return users;
  }

  /**
   * Keyset-paginated player directory (USERS-01/USERS-02/USERS-03, D-02..D-08).
   *
   * Ordering is `isOnline desc, openToContest desc, lastActiveAt desc nulls last,
   * id asc`. Membership (players only, excluding the caller and mutually-blocked
   * users) lives inside `baseWhere` and is applied BEFORE pagination, so a
   * filtered row can never consume a page slot (RESEARCH Pitfall 9, T-03-02).
   * The next cursor is omitted on the final/empty page so a client can never
   * issue one extra empty fetch.
   */
  async getDirectory(currentUserId: string, query: DirectoryQueryDto) {
    const limit = Math.min(query.limit ?? 20, 50);
    const blocked = await this.blocksService.getMutualBlockIds(currentUserId);

    const baseWhere: Prisma.UserWhereInput = {
      deletedAt: null,
      // WR-05: mirror `getAllUsers` — a player must carry the `user` role and
      // NO other role, so admin/staff accounts are never surfaced in the
      // client-facing directory.
      roles: {
        some: { role: { name: 'user' } },
        none: { role: { name: { not: 'user' } } },
      },
      id: { notIn: [currentUserId, ...blocked] },
    };

    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    const where: Prisma.UserWhereInput = cursor
      ? { AND: [baseWhere, buildKeysetWhere(cursor)] }
      : baseWhere;

    const rows = await this.prisma.user.findMany({
      where,
      orderBy: [
        { isOnline: 'desc' },
        { openToContest: 'desc' },
        { lastActiveAt: { sort: 'desc', nulls: 'last' } },
        { id: 'asc' },
      ],
      take: limit + 1,
      select: {
        id: true,
        username: true,
        firstname: true,
        lastname: true,
        image: true,
        wins: true,
        losses: true,
        isOnline: true,
        openToContest: true,
        lastActiveAt: true,
      },
    });

    const hasNextPage = rows.length > limit;
    const page = hasNextPage ? rows.slice(0, limit) : rows;

    // Never index an empty page (review cycle-3 LOW). Build an explicit
    // DirectoryCursor: the row's `lastActiveAt` is `Date | null` but the cursor
    // expects an ISO string, so map null-safely (review cycle-6 MEDIUM).
    const last = page.length > 0 ? page[page.length - 1] : null;
    const nextCursor =
      hasNextPage && last
        ? encodeCursor({
            isOnline: last.isOnline,
            openToContest: last.openToContest,
            lastActiveAt: last.lastActiveAt?.toISOString() ?? null,
            id: last.id,
          })
        : null;

    return {
      data: page.map((row) => ({
        id: row.id,
        username: row.username,
        firstname: row.firstname,
        lastname: row.lastname,
        image: row.image,
        wins: row.wins,
        losses: row.losses,
        isOnline: row.isOnline,
        openToContest: row.openToContest,
      })),
      meta: { nextCursor, hasNextPage },
    };
  }

  /**
   * GET /users/presence (WR-03 cap + WR-08 block filter).
   *
   * Resolves online state for caller-supplied ids. The caller's own id and any
   * mutually-blocked user are stripped before the Redis read, so this endpoint
   * cannot be used to observe the online state of a user who blocked the caller
   * — consistent with `getDirectory`. Purely subtractive: it only removes
   * entries, never adds.
   */
  async getPresence(currentUserId: string, ids: string[]) {
    // WR-03: cap the fan-out. Each id costs Redis round-trips, so an unbounded
    // list is an authenticated amplification vector.
    const requested = ids.slice(0, 100);
    if (requested.length === 0) return {};

    const blocked = await this.blocksService.getMutualBlockIds(currentUserId);
    const excluded = new Set([currentUserId, ...blocked]);
    const allowed = requested.filter((id) => !excluded.has(id));

    return this.presenceService.getOnlineStatus(allowed);
  }

  /**
   * Save user's preferred categories (games/activities)
   */
  async savePreferredCategories(userId: string, categoryIds: string[]) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Verify all category IDs exist
    const categories = await this.prisma.category.findMany({
      where: { id: { in: categoryIds } },
    });

    if (categories.length !== categoryIds.length) {
      throw new NotFoundException('One or more categories not found');
    }

    // Update user's preferred categories (replace existing)
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        preferredCategories: {
          set: categoryIds.map((id) => ({ id })),
        },
      },
      include: {
        preferredCategories: true,
      },
    });

    return new UserEntity(updatedUser);
  }

  /**
   * Get user's preferred categories
   */
  async getPreferredCategories(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferredCategories: {
          include: { parent: true },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');

    return user.preferredCategories;
  }

  /**
   * Update user preferences
   */
  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const currentPreferences = (user.preferences as any) || {};
    const updatedPreferences = {
      ...currentPreferences,
      ...dto,
    };

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        preferences: updatedPreferences,
        // D-21: `preferences` stays canonical; mirror openToContest into the
        // queryable column only when the client actually sent the field.
        ...(dto.openToContest !== undefined
          ? { openToContest: dto.openToContest }
          : {}),
      },
      include: { roles: { include: { role: true } } },
    });

    return new UserEntity(updatedUser);
  }

  /**
   * Search users by username, firstname or lastname.
   * Intended for participant/opponent search by any authenticated user.
   * Excludes the searching user and any mutually blocked users.
   */
  async searchUsers(query: string, limit: number = 5, currentUserId?: string) {
    if (!query || query.trim().length < 2) return [];

    const blockedUserIds = currentUserId
      ? await this.blocksService.getMutualBlockIds(currentUserId)
      : [];

    const excludedIds: string[] = [];
    if (currentUserId) excludedIds.push(currentUserId);
    if (blockedUserIds.length > 0) excludedIds.push(...blockedUserIds);

    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(excludedIds.length > 0 ? { id: { notIn: excludedIds } } : {}),
        roles: {
          some: { role: { name: 'user' } },
        },
        OR: [
          { username: { contains: query, mode: 'insensitive' } },
          { firstname: { contains: query, mode: 'insensitive' } },
          { lastname: { contains: query, mode: 'insensitive' } },
        ],
      },
      take: limit,
      select: {
        id: true,
        username: true,
        firstname: true,
        lastname: true,
        image: true,
      },
      orderBy: { username: 'asc' },
    });

    return users;
  }

  /**
   * Register/refresh a device's Expo push token (D-18/D-19/D-20).
   *
   * Multi-device: upserts into `PushToken` keyed on the unique token (a
   * re-registered token is reassigned to the current user) while ALSO writing
   * `User.expoPushToken` so shipped mobile builds that read the legacy column
   * keep working (C1). A token that fails `Expo.isExpoPushToken` is rejected
   * with 400 and nothing is stored (WARNING 4).
   */
  async updatePushToken(userId: string, token: string, platform = 'unknown') {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (!this.expoPushService.isExpoPushToken(token)) {
      throw new BadRequestException('Invalid push token');
    }

    await this.prisma.pushToken.upsert({
      where: { token },
      update: { userId, platform, lastSeenAt: new Date() },
      create: { userId, token, platform, lastSeenAt: new Date() },
    });

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: { expoPushToken: token },
    });

    return {
      message: 'Push token updated successfully',
      token: updatedUser.expoPushToken,
    };
  }

  /**
   * Remove the current device's token row on logout (D-20). Clears the legacy
   * column only when it still points at the removed token.
   */
  async removePushToken(userId: string, token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token, userId } });
    await this.prisma.user.updateMany({
      where: { id: userId, expoPushToken: token },
      data: { expoPushToken: null },
    });

    return { message: 'Push token removed successfully' };
  }
}
