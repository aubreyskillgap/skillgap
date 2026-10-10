import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from '../../../prisma/prisma.service';
import { paginate, PaginatedResult } from '../../../common/utils/paginator';
import { CreateBroadcastDto } from '../dto/create-broadcast.dto';
import { AudienceQueryDto } from '../dto/audience-query.dto';
import { buildAudienceWhere, AudienceSegment } from '../types/audience';
import { ExpoPushService } from './expo-push.service';

export interface ResolvedRecipient {
  userId: string;
  token: string;
}

/**
 * Broadcast compose + audience resolution + dispatch orchestration
 * (NOTF-01/NOTF-02).
 *
 * The request path never waits on Expo (criterion #3): `create` resolves the
 * audience to enforce the zero-recipient gate (D-04), persists the `Broadcast`
 * with its `pickedUserIds`, then enqueues one `dispatch-broadcast` job. The
 * processor re-resolves at fire time so a scheduled broadcast is not frozen.
 */
@Injectable()
export class BroadcastService {
  private readonly logger = new Logger(BroadcastService.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('push') private pushQueue: Queue,
    private expoPushService: ExpoPushService,
  ) {}

  async create(userId: string, dto: CreateBroadcastDto) {
    const segment: AudienceSegment = dto.segment ?? 'all';
    const pickedUserIds = dto.userIds ?? [];

    const count = await this.countRecipients(segment, pickedUserIds);
    if (count === 0) {
      throw new BadRequestException('No eligible recipients for this audience');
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
      `Broadcast ${broadcast.id} queued for ${count} eligible user(s)`,
    );

    return { id: broadcast.id, status: broadcast.status };
  }

  /**
   * Distinct eligible USER count (D-04 semantics). `buildAudienceWhere` already
   * excludes token-less users, so the count reflects deliverable users.
   */
  async countRecipients(
    segment: AudienceSegment,
    pickedUserIds: string[] = [],
  ): Promise<number> {
    return this.prisma.user.count({
      where: buildAudienceWhere(segment, pickedUserIds),
    });
  }

  /**
   * Resolve the deduped (userId, token) set at send time. The query half of the
   * token filter is `buildAudienceWhere`; the runtime half is
   * `ExpoPushService.isExpoPushToken` so a malformed/legacy token is never a
   * delivery target (WARNING 4).
   */
  async resolveRecipients(
    segment: AudienceSegment,
    pickedUserIds: string[] = [],
  ): Promise<ResolvedRecipient[]> {
    const users = await this.prisma.user.findMany({
      where: buildAudienceWhere(segment, pickedUserIds),
      select: { id: true, pushTokens: { select: { token: true } } },
    });

    const seen = new Set<string>();
    const recipients: ResolvedRecipient[] = [];
    for (const user of users) {
      for (const { token } of user.pushTokens) {
        if (seen.has(token)) continue;
        if (!this.expoPushService.isExpoPushToken(token)) continue;
        seen.add(token);
        recipients.push({ userId: user.id, token });
      }
    }
    return recipients;
  }

  /** Paginated, searchable audience picker (D-03). */
  async listAudience(
    query: AudienceQueryDto,
  ): Promise<PaginatedResult<unknown>> {
    const { page, perPage, search } = query;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      AND: [
        { OR: [{ status: null }, { status: { not: 'blocked' } }] },
        ...(search
          ? [
              {
                OR: [
                  {
                    username: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    firstname: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    lastname: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };

    return paginate(
      this.prisma,
      'user',
      {
        where,
        select: {
          id: true,
          username: true,
          firstname: true,
          lastname: true,
          image: true,
          isOnline: true,
          openToContest: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      { page, perPage },
    );
  }
}
