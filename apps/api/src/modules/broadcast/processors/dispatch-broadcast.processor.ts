import { Logger } from '@nestjs/common';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { BroadcastService } from '../services/broadcast.service';
import { AudienceSegment } from '../types/audience';

const BATCH_SIZE = 100;

/**
 * `push` queue consumer — fan-out only (NOTF-01).
 *
 * Resolves the broadcast's eligible tokens, persists one `BroadcastRecipient`
 * per token, then enqueues ≤100-token `send-batch` jobs on the distinct
 * `push-batch` queue. `@nestjs/bullmq` creates one Worker per `@Processor`, so
 * `push` carries ONLY `dispatch-broadcast` (BLOCKER 2).
 */
@Processor('push', { concurrency: 4, limiter: { max: 5, duration: 1000 } })
export class DispatchBroadcastProcessor extends WorkerHost {
  private readonly logger = new Logger(DispatchBroadcastProcessor.name);

  constructor(
    private prisma: PrismaService,
    private broadcast: BroadcastService,
    @InjectQueue('push-batch') private pushBatchQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<{ broadcastId: string }>): Promise<void> {
    const { broadcastId } = job.data;

    const broadcast = await this.prisma.broadcast.findUnique({
      where: { id: broadcastId },
    });
    if (!broadcast) {
      this.logger.warn(`Broadcast ${broadcastId} not found — skipping fan-out`);
      return;
    }

    // Idempotent scheduled|sending -> sending so a scheduled broadcast leaves
    // `scheduled` when its delayed job fires (review MEDIUM).
    await this.prisma.broadcast.updateMany({
      where: { id: broadcastId, status: { in: ['scheduled', 'sending'] } },
      data: { status: 'sending' },
    });

    const tokens = await this.broadcast.resolveRecipients(
      broadcast.segment as AudienceSegment,
      broadcast.pickedUserIds,
    );

    if (tokens.length === 0) {
      await this.prisma.broadcast.updateMany({
        where: { id: broadcastId },
        data: { status: 'failed', recipientCount: 0 },
      });
      this.logger.warn(
        `Broadcast ${broadcastId} resolved zero eligible tokens`,
      );
      return;
    }

    await this.prisma.broadcastRecipient.createMany({
      data: tokens.map((t) => ({
        broadcastId,
        userId: t.userId,
        token: t.token,
        status: 'queued',
      })),
      skipDuplicates: true,
    });

    // Re-read the PERSISTED rows and chunk THOSE ids. `createMany` returns only a
    // count, so on a duplicate-suppressed retry the freshly generated `data` ids
    // would be dead (review MEDIUM).
    const rows = await this.prisma.broadcastRecipient.findMany({
      where: { broadcastId },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });

    const batches: string[][] = [];
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      batches.push(rows.slice(i, i + BATCH_SIZE).map((r) => r.id));
    }

    await this.pushBatchQueue.addBulk(
      batches.map((recipientIds, batchIndex) => ({
        name: 'send-batch',
        data: { broadcastId, batchIndex, recipientIds },
        opts: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
        },
      })),
    );

    await this.prisma.broadcast.updateMany({
      where: { id: broadcastId },
      data: { recipientCount: tokens.length },
    });

    this.logger.log(
      `Broadcast ${broadcastId} fanned out ${tokens.length} token(s) in ${batches.length} batch(es)`,
    );
  }
}
