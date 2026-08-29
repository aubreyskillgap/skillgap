import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  private redis: Redis;
  private readonly ONLINE_USERS_KEY = 'online_users';
  private readonly USER_SOCKETS_PREFIX = 'user_sockets:';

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
   * Atomsically removes a socket and returns true if the user is now fully offline
   */
  async markOffline(userId: string, socketId: string): Promise<boolean> {
    const userSocketKey = `${this.USER_SOCKETS_PREFIX}${userId}`;
    
    // Atomic operation using Lua script
    const script = `
      redis.call('HDEL', KEYS[1], ARGV[1])
      local remaining = redis.call('HLEN', KEYS[1])
      if remaining == 0 then
        redis.call('SREM', KEYS[2], ARGV[2])
        return 1
      end
      return 0
    `;
    
    const result = await this.redis.eval(
      script,
      2,
      userSocketKey,
      this.ONLINE_USERS_KEY,
      socketId,
      userId
    );
    
    if (result === 1) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lastActiveAt: new Date() },
      }).catch(err => console.error("Failed to update lastActiveAt for fully offline user: ", err));
      return true;
    }

    return false;
  }

  async forceOffline(userId: string): Promise<void> {
    const pipeline = this.redis.pipeline();
    pipeline.srem(this.ONLINE_USERS_KEY, userId);
    pipeline.del(`${this.USER_SOCKETS_PREFIX}${userId}`);
    await pipeline.exec();

    await this.prisma.user.update({
      where: { id: userId },
      data: { lastActiveAt: new Date() },
    }).catch(err => console.error("Failed to update lastActiveAt during forceOffline: ", err));
  }

  async getOnlineStatus(userIds: string[]): Promise<Record<string, boolean>> {
    if (userIds.length === 0) return {};
    
    const results = await this.redis.smismember(this.ONLINE_USERS_KEY, ...userIds);
    const statusMap: Record<string, boolean> = {};
    
    userIds.forEach((id, index) => {
      statusMap[id] = results[index] === 1;
    });
    
    return statusMap;
  }

  async getOnlineCount(): Promise<number> {
    return this.redis.scard(this.ONLINE_USERS_KEY);
  }
}
