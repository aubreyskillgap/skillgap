import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from '../../../prisma/prisma.service';
import { paginate, PaginatedResult } from '../../../common/utils/paginator';
import { CreateBroadcastDto } from '../dto/create-broadcast.dto';
import { AudienceQueryDto } from '../dto/audience-query.dto';
import { BroadcastQueryDto } from '../dto/broadcast-query.dto';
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

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('scheduledAt must be in the future');
    }

    // Zero-recipient gate against the CURRENT audience (D-04). For a scheduled
    // send the audience is re-resolved at fire time, never frozen (D-06).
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
        status: scheduledAt ? 'scheduled' : 'sending',
        scheduledAt,
        createdById: userId,
      },
    });

    const delay = scheduledAt
      ? Math.max(0, scheduledAt.getTime() - Date.now())
      : 0;

    try {
      await this.pushQueue.add(
        'dispatch-broadcast',
        { broadcastId: broadcast.id },
        {
          // A scheduled job is keyed by the raw broadcast UUID (no `:` — Pitfall 2)
          // so cancel/reschedule can address it via `getJob(broadcast.id)`.
          ...(scheduledAt ? { delay, jobId: broadcast.id } : {}),
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
        },
      );
    } catch (error) {
      // Enqueue failed (e.g. Redis unavailable). Remove the just-created row so
      // it is not orphaned in a non-terminal `sending`/`scheduled` state with no
      // job — the client is told nothing was queued and can safely retry without
      // leaving a duplicate behind (WR-03).
      await this.prisma.broadcast
        .deleteMany({ where: { id: broadcast.id } })
        .catch(() => undefined);
      throw error;
    }

    // Log broadcast id + counts only — never tokens (C8 / T-05-03).
    this.logger.log(
      `Broadcast ${broadcast.id} ${scheduledAt ? 'scheduled' : 'queued'} for ${count} eligible user(s)`,
    );

    return { id: broadcast.id, status: broadcast.status };
  }

  /** Paginated, searchable history list (D-22). */
  async findAll(query: BroadcastQueryDto) {
    const where: Prisma.BroadcastWhereInput = query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { body: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    return paginate(
      this.prisma,
      'broadcast',
      { where, orderBy: { createdAt: 'desc' } },
      { page: query.page, perPage: query.perPage },
    );
  }

  async findOne(id: string) {
    const broadcast = await this.prisma.broadcast.findUnique({ where: { id } });
    if (!broadcast) {
      throw new NotFoundException('Broadcast not found');
    }
    return broadcast;
  }

  /** Per-recipient delivery drill-down (D-17/D-22). */
  async findRecipients(id: string, query: BroadcastQueryDto) {
    await this.findOne(id);
    return paginate(
      this.prisma,
      'broadcastRecipient',
      { where: { broadcastId: id }, orderBy: { updatedAt: 'desc' } },
      { page: query.page, perPage: query.perPage },
    );
  }

  /** Cancel a scheduled broadcast (D-11): remove the delayed job, mark cancelled. */
  async cancel(id: string) {
    const broadcast = await this.prisma.broadcast.findUnique({ where: { id } });
    if (!broadcast) {
      throw new NotFoundException('Broadcast not found');
    }
    if (broadcast.status !== 'scheduled') {
      throw new BadRequestException(
        'Only a scheduled broadcast can be cancelled',
      );
    }

    // Persist the authoritative `cancelled` state BEFORE touching the queue. If
    // the delayed job survives a removal failure it is still harmless: the
    // dispatcher only fans out `scheduled`/`sending` rows, so a stale job bails
    // at fire time. Ordering the write first avoids leaving the broadcast
    // `scheduled` with no job when the update fails after a successful remove
    // (WR-11).
    const cancelled = await this.prisma.broadcast.update({
      where: { id },
      data: { status: 'cancelled' },
    });

    await this.pushQueue
      .getJob(id)
      .then((job) => job?.remove())
      .catch((error) =>
        this.logger.warn(
          `Broadcast ${id} cancelled but its delayed job could not be removed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        ),
      );

    return cancelled;
  }

  /**
   * Reschedule a scheduled broadcast (D-11, Pitfall 1). The existing delayed job
   * MUST be removed before re-adding: a `jobId`-keyed add over an existing job is
   * a silent no-op.
   */
  async reschedule(id: string, scheduledAt: string) {
    const broadcast = await this.prisma.broadcast.findUnique({ where: { id } });
    if (!broadcast) {
      throw new NotFoundException('Broadcast not found');
    }
    if (broadcast.status !== 'scheduled') {
      throw new BadRequestException(
        'Only a scheduled broadcast can be rescheduled',
      );
    }

    const when = new Date(scheduledAt);
    if (when.getTime() <= Date.now()) {
      throw new BadRequestException('scheduledAt must be in the future');
    }

    const job = await this.pushQueue.getJob(id);
    await job?.remove();

    try {
      await this.pushQueue.add(
        'dispatch-broadcast',
        { broadcastId: id },
        {
          delay: Math.max(0, when.getTime() - Date.now()),
          jobId: id,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
        },
      );
    } catch (error) {
      // The old delayed job was already removed above, so a failed re-add
      // (e.g. a Redis flap between the remove and the add) would leave the
      // broadcast `scheduled` with no job that will ever fire (WR-11). Restore
      // the previous delay best-effort before surfacing the error so the
      // broadcast stays deliverable at its original time.
      const previousDelay = broadcast.scheduledAt
        ? Math.max(0, broadcast.scheduledAt.getTime() - Date.now())
        : 0;
      await this.pushQueue
        .add(
          'dispatch-broadcast',
          { broadcastId: id },
          { delay: previousDelay, jobId: id },
        )
        .catch(() => undefined);
      throw error;
    }

    return this.prisma.broadcast.update({
      where: { id },
      data: { scheduledAt: when },
    });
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
