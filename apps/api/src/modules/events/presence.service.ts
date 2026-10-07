import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  private redis: Redis;
  private readonly ONLINE_USERS_KEY = 'online_users';
  private readonly USER_SOCKETS_PREFIX = 'user_sockets:';

  /**
   * D-09/D-10: the client heartbeats every 60s; the lease lives 3x that. A
   * heartbeat-managed session whose lease lapses is reconciled back offline by
   * the gateway-owned sweeper (see `sweepExpired`).
   */
  static readonly PRESENCE_TTL_SECONDS = 180;

  /** The per-user managed-socket SET is retained longer than the lease so a
   *  lapsed-but-not-yet-swept session keeps its managed-socket marker. */
  static readonly PRESENCE_MANAGED_TTL_SECONDS = 3600;

  private readonly PRESENCE_PREFIX = 'presence:';
  private readonly PRESENCE_MANAGED_PREFIX = 'presence_managed:';

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.redis = new Redis({
      host: this.configService.get('REDIS_HOST') || 'localhost',
      port: this.configService.get('REDIS_PORT') || 6379,
    });
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }

  /**
   * Connect is the PRIMARY online signal (D-10 / review HIGH-2): a connected
   * client is online even if it never heartbeats, so already-shipped
   * non-heartbeating builds are never flipped offline by the TTL. Connect does
   * NOT open the lease nor mark the socket heartbeat-managed.
   */
  async markOnline(userId: string, socketId: string): Promise<void> {
    const userSocketKey = `${this.USER_SOCKETS_PREFIX}${userId}`;
    const pipeline = this.redis.pipeline();
    pipeline.sadd(this.ONLINE_USERS_KEY, userId);
    pipeline.hset(userSocketKey, socketId, Date.now());
    // Auto-cleanup stale socket hash after 1 hour if no updates
    pipeline.expire(userSocketKey, 3600);
    await pipeline.exec();
  }

  /**
   * Refresh the heartbeat lease and record THIS socket as heartbeat-managed.
   * One atomic Lua `eval` reads-then-writes so the "first lease" transition is
   * race-free (RESEARCH Pattern 2 / "Don't Hand-Roll"). Returns `true` only when
   * the lease did NOT already exist, so callers write the DB / broadcast only on
   * a real transition (no per-beat amplification).
   */
  async touch(userId: string, socketId: string): Promise<boolean> {
    const presenceKey = `${this.PRESENCE_PREFIX}${userId}`;
    const managedKey = `${this.PRESENCE_MANAGED_PREFIX}${userId}`;
    const userSocketKey = `${this.USER_SOCKETS_PREFIX}${userId}`;

    const script = `
      local existed = redis.call('EXISTS', KEYS[1])
      redis.call('SET', KEYS[1], '1', 'EX', ARGV[1])
      redis.call('SADD', KEYS[2], ARGV[2])
      redis.call('EXPIRE', KEYS[2], ARGV[3])
      redis.call('SADD', KEYS[3], ARGV[4])
      return existed
    `;

    const existed = await this.redis.eval(
      script,
      3,
      presenceKey,
      managedKey,
      this.ONLINE_USERS_KEY,
      PresenceService.PRESENCE_TTL_SECONDS,
      socketId,
      PresenceService.PRESENCE_MANAGED_TTL_SECONDS,
      userId,
    );

    const pipeline = this.redis.pipeline();
    pipeline.hset(userSocketKey, socketId, Date.now());
    pipeline.expire(userSocketKey, 3600);
    await pipeline.exec();

    return Number(existed) === 0;
  }

  /**
   * Transition-only projection write: flips `User.isOnline` true only when the
   * row is currently false, and reports whether a row actually transitioned.
   */
  async markDbOnline(userId: string): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id: userId, isOnline: false },
      data: { isOnline: true },
    });
    return result.count > 0;
  }

  /**
   * Removes a socket on disconnect. The disconnecting socket is SREM'd from the
   * managed-socket SET on EVERY disconnect so a closed managed socket stops
   * counting toward the all-managed rule. When the last socket leaves the user
   * is fully offline: the online SET entry and both presence keys are cleared
   * and `isOnline` flips false. Returns true when the user is now fully offline.
   */
  async markOffline(userId: string, socketId: string): Promise<boolean> {
    const userSocketKey = `${this.USER_SOCKETS_PREFIX}${userId}`;
    const presenceKey = `${this.PRESENCE_PREFIX}${userId}`;
    const managedKey = `${this.PRESENCE_MANAGED_PREFIX}${userId}`;

    // Atomic operation using Lua script
    const script = `
      redis.call('HDEL', KEYS[1], ARGV[1])
      redis.call('SREM', KEYS[3], ARGV[1])
      local remaining = redis.call('HLEN', KEYS[1])
      if remaining == 0 then
        redis.call('SREM', KEYS[2], ARGV[2])
        redis.call('DEL', KEYS[4])
        redis.call('DEL', KEYS[3])
        return 1
      end
      return 0
    `;

    const result = await this.redis.eval(
      script,
      4,
      userSocketKey,
      this.ONLINE_USERS_KEY,
      managedKey,
      presenceKey,
      socketId,
      userId,
    );

    if (Number(result) === 1) {
      await this.prisma.user
        .updateMany({
          where: { id: userId },
          data: { isOnline: false, lastActiveAt: new Date() },
        })
        .catch((err) =>
          console.error(
            'Failed to update offline state for fully offline user: ',
            err,
          ),
        );
      return true;
    }

    return false;
  }

  async forceOffline(userId: string): Promise<void> {
    const pipeline = this.redis.pipeline();
    pipeline.srem(this.ONLINE_USERS_KEY, userId);
    pipeline.del(`${this.USER_SOCKETS_PREFIX}${userId}`);
    pipeline.del(`${this.PRESENCE_PREFIX}${userId}`);
    pipeline.del(`${this.PRESENCE_MANAGED_PREFIX}${userId}`);
    await pipeline.exec();

    await this.prisma.user
      .updateMany({
        where: { id: userId },
        data: { isOnline: false, lastActiveAt: new Date() },
      })
      .catch((err) =>
        console.error(
          'Failed to update offline state during forceOffline: ',
          err,
        ),
      );
  }

  /**
   * Reads presence for a batch of ids, preserving the existing
   * `Record<string, boolean>` shape. The per-user TTL lease is authoritative
   * ONLY when EVERY currently-connected socket for the user is
   * heartbeat-managed (cycle-3 LOW / review HIGH-2): a lapsed lease then reads
   * offline before the sweeper runs. If any live socket is NOT managed (an
   * already-shipped build, or a second device that has never heartbeated), the
   * legacy `online_users` SET membership is the truth — connect stays primary.
   */
  async getOnlineStatus(userIds: string[]): Promise<Record<string, boolean>> {
    if (userIds.length === 0) return {};

    const pipeline = this.redis.pipeline();
    for (const id of userIds) {
      pipeline.sismember(this.ONLINE_USERS_KEY, id);
      pipeline.smembers(`${this.PRESENCE_MANAGED_PREFIX}${id}`);
      pipeline.hkeys(`${this.USER_SOCKETS_PREFIX}${id}`);
      pipeline.exists(`${this.PRESENCE_PREFIX}${id}`);
    }

    const res = await pipeline.exec();
    const statusMap: Record<string, boolean> = {};

    userIds.forEach((id, index) => {
      const base = index * 4;
      const inOnlineSet = Number(res?.[base]?.[1] ?? 0) === 1;
      const managed = new Set((res?.[base + 1]?.[1] as string[]) ?? []);
      const liveSockets = (res?.[base + 2]?.[1] as string[]) ?? [];
      const leaseExists = Number(res?.[base + 3]?.[1] ?? 0) === 1;

      if (!inOnlineSet) {
        statusMap[id] = false;
        return;
      }

      const nonManagedLive = liveSockets.some(
        (socketId) => !managed.has(socketId),
      );
      if (nonManagedLive) {
        // Legacy connect-primary truth (the user is in `online_users`).
        statusMap[id] = true;
        return;
      }

      if (managed.size > 0) {
        // Every live socket is heartbeat-managed (or none are live yet): the
        // user-level lease is the truth, so a lapsed lease reads offline.
        statusMap[id] = leaseExists;
        return;
      }

      // No managed sockets at all — a shipped non-heartbeating session.
      statusMap[id] = true;
    });

    return statusMap;
  }

  /**
   * Reconcile the DB projection the directory orders by. A member is dead when
   * EITHER (a) every live socket is heartbeat-managed AND its user-level lease
   * has lapsed, OR (b) it has no live sockets and no managed markers at all — a
   * stale legacy session whose socket hash expired without a graceful
   * disconnect (WR-02). Invariant: a live non-managed socket exempts the user.
   * Cleans up the dead members' keys, flips `isOnline` false, and RETURNS the
   * dead ids; broadcasting is the gateway's responsibility.
   */
  async sweepExpired(): Promise<string[]> {
    const online = await this.redis.smembers(this.ONLINE_USERS_KEY);
    if (online.length === 0) return [];

    // Cheap read pass to shortlist candidates; the authoritative "still dead?"
    // check and the key deletion then happen atomically per candidate inside
    // `reconcileIfDead` (WR-04), so a heartbeat that lands after this read is
    // observed and the user is spared.
    const pipeline = this.redis.pipeline();
    for (const id of online) {
      pipeline.hkeys(`${this.USER_SOCKETS_PREFIX}${id}`);
      pipeline.smembers(`${this.PRESENCE_MANAGED_PREFIX}${id}`);
      pipeline.exists(`${this.PRESENCE_PREFIX}${id}`);
    }

    const res = await pipeline.exec();
    const candidates: string[] = [];

    online.forEach((id, index) => {
      const base = index * 3;
      const liveSockets = (res?.[base]?.[1] as string[]) ?? [];
      const managed = new Set((res?.[base + 1]?.[1] as string[]) ?? []);
      const leaseExists = Number(res?.[base + 2]?.[1] ?? 0) === 1;

      const nonManagedLive = liveSockets.filter(
        (socketId) => !managed.has(socketId),
      );
      // WR-02: a member with NO live sockets and NO managed markers is a stale
      // legacy (already-shipped, non-heartbeating) session whose socket hash has
      // expired without a graceful disconnect ever SREM-ing it from
      // `online_users`. Reconcile it too, otherwise `isOnline` stays true
      // forever and the directory keeps reporting the user online.
      const noLiveState = liveSockets.length === 0 && managed.size === 0;
      const lapsedManaged =
        nonManagedLive.length === 0 && managed.size > 0 && !leaseExists;
      if (noLiveState || lapsedManaged) {
        candidates.push(id);
      }
    });

    if (candidates.length === 0) return [];

    // Re-check-and-delete atomically per candidate so the read above can never
    // delete a session that heartbeated in the meantime.
    const dead: string[] = [];
    for (const id of candidates) {
      if (await this.reconcileIfDead(id)) {
        dead.push(id);
      }
    }

    if (dead.length === 0) return [];

    await this.prisma.user.updateMany({
      where: { id: { in: dead } },
      data: { isOnline: false, lastActiveAt: new Date() },
    });

    return dead;
  }

  /**
   * Atomically re-evaluate the dead condition and clean up the user's keys in a
   * single Lua `eval` (WR-04). Because Redis serialises the script, a `touch()`
   * that raced the sweeper's read pass is observed here: if the lease now
   * exists, or a live non-managed socket appeared, the user is spared and
   * nothing is deleted. Returns true when the user was reconciled.
   */
  private async reconcileIfDead(userId: string): Promise<boolean> {
    const script = `
      local liveSockets = redis.call('HKEYS', KEYS[1])
      local managed = redis.call('SMEMBERS', KEYS[3])
      local leaseExists = redis.call('EXISTS', KEYS[4])

      local managedSet = {}
      for i = 1, #managed do
        managedSet[managed[i]] = true
      end

      local nonManagedLive = 0
      for i = 1, #liveSockets do
        if not managedSet[liveSockets[i]] then
          nonManagedLive = nonManagedLive + 1
        end
      end

      local noLiveState = (#liveSockets == 0 and #managed == 0)
      local lapsedManaged = (nonManagedLive == 0 and #managed > 0 and leaseExists == 0)

      if noLiveState or lapsedManaged then
        redis.call('SREM', KEYS[2], ARGV[1])
        redis.call('DEL', KEYS[4])
        redis.call('DEL', KEYS[3])
        redis.call('DEL', KEYS[1])
        return 1
      end
      return 0
    `;

    const result = await this.redis.eval(
      script,
      4,
      `${this.USER_SOCKETS_PREFIX}${userId}`,
      this.ONLINE_USERS_KEY,
      `${this.PRESENCE_MANAGED_PREFIX}${userId}`,
      `${this.PRESENCE_PREFIX}${userId}`,
      userId,
    );

    return Number(result) === 1;
  }

  async getOnlineCount(): Promise<number> {
    return this.redis.scard(this.ONLINE_USERS_KEY);
  }
}
