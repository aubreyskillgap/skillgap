import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateBroadcastDto } from '../dto/create-broadcast.dto';

/**
 * Broadcast compose + dispatch orchestration (NOTF-01).
 *
 * The tracer path: persist a `Broadcast`, enqueue exactly one `dispatch-broadcast`
 * job, and return immediately — the request never waits on Expo (criterion #3).
 * Recipients are materialized by `DispatchBroadcastProcessor`, not here.
 */
@Injectable()
export class BroadcastService {
  private readonly logger = new Logger(BroadcastService.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('push') private pushQueue: Queue,
  ) {}

  async create(userId: string, dto: CreateBroadcastDto) {
    const segment = dto.segment ?? 'all';
    const pickedUserIds = dto.userIds ?? [];

    const eligible = await this.prisma.user.findMany({
      where: this.buildAudienceWhere(segment, pickedUserIds),
      select: { id: true },
    });

    if (eligible.length === 0) {
      throw new BadRequestException(
        'No eligible recipients for this broadcast',
      );
    }

    const broadcast = await this.prisma.broadcast.create({
      data: {
        title: dto.title,
        body: dto.body,
        imageUrl: dto.imageUrl ?? null,
        segment,
        pickedUserIds,
        status: 'sending',
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        createdById: userId,
      },
    });

    await this.pushQueue.add(
      'dispatch-broadcast',
      { broadcastId: broadcast.id },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
      },
    );

    // Log broadcast id + counts only — never tokens (C8 / T-05-03).
    this.logger.log(
      `Broadcast ${broadcast.id} queued for ${eligible.length} eligible user(s)`,
    );

    return { id: broadcast.id, status: broadcast.status };
  }

  /**
   * Resolve the deduped set of eligible (userId, token) pairs for a broadcast's
   * segment + explicit picks. The fan-out processor persists one recipient row
   * per returned token (D-14/D-17).
   */
  async resolveEligibleTokens(
    segment: string,
    pickedUserIds: string[],
  ): Promise<Array<{ userId: string; token: string }>> {
    const users = await this.prisma.user.findMany({
      where: this.buildAudienceWhere(segment, pickedUserIds),
      select: { id: true, pushTokens: { select: { token: true } } },
    });

    const seen = new Set<string>();
    const tokens: Array<{ userId: string; token: string }> = [];
    for (const user of users) {
      for (const { token } of user.pushTokens) {
        if (seen.has(token)) continue;
        seen.add(token);
        tokens.push({ userId: user.id, token });
      }
    }
    return tokens;
  }

  /**
   * Null-safe eligibility (D-05 / review HIGH): `User.status` is `String?` and
   * registration leaves it NULL (production-normal), so a bare
   * `status: { not: 'blocked' }` would drop every NULL-status user. The `OR`
   * keeps NULL-status users eligible while still excluding blocked users.
   */
  private buildAudienceWhere(segment: string, pickedUserIds: string[]) {
    const eligibility = {
      deletedAt: null,
      OR: [{ status: null }, { status: { not: 'blocked' } }],
      pushTokens: { some: {} },
    };

    const segmentWhere = this.segmentWhere(segment);

    if (pickedUserIds.length > 0) {
      return {
        AND: [
          eligibility,
          { OR: [segmentWhere, { id: { in: pickedUserIds } }] },
        ],
      };
    }

    return { AND: [eligibility, segmentWhere] };
  }

  private segmentWhere(segment: string): Record<string, unknown> {
    switch (segment) {
      case 'openToContest':
        return { openToContest: true };
      case 'onlineNow':
        return { isOnline: true };
      case 'playersOnly':
        return { roles: { some: { role: { name: 'user' } } } };
      default:
        return {};
    }
  }
}
