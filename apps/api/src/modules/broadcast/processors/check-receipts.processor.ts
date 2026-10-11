import { Logger } from '@nestjs/common';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { ExpoPushService } from '../services/expo-push.service';

export const MAX_SWEEPS = 5;
const SWEEP_DELAY_MS = 2 * 60 * 1000;
const SWEEP_BACKOFF_MS = 5 * 60 * 1000;
// Absolute wall-clock ceiling for the whole sweep chain. Even if the batch
// queue stays backlogged, the broadcast is finalized once this is reached so a
// stuck dependency cannot grow the queue without bound (WR-09).
const MAX_SWEEP_WINDOW_MS = 6 * 60 * 60 * 1000;

interface CheckReceiptsJob {
  broadcastId: string;
  sweepCount: number;
  deadline?: number;
}

interface RecipientRow {
  status: string;
  receiptId: string | null;
  receiptCheckedAt: Date | null;
}

/** A row is non-terminal while undelivered (`queued`) or unconfirmed (`sent` w/o receipt check). */
function isNonTerminal(row: RecipientRow): boolean {
  if (row.status === 'queued') return true;
  if (row.status === 'sent' && row.receiptId && !row.receiptCheckedAt)
    return true;
  return false;
}

/**
 * Delayed `push-receipts` consumer (NOTF-02 / D-16). Fetches Expo receipts in
 * ≤300-id chunks, prunes `DeviceNotRegistered` tokens, records genuine
 * delivery-phase errors as `failed`, and re-enqueues itself until the broadcast
 * provably converges to a terminal status.
 *
 * Convergence (review MEDIUM): the successor is decided by ANY non-terminal row
 * (including still-`queued`), and the `MAX_SWEEPS` cutoff only force-fails rows
 * once the broadcast's `push-batch` queue is drained — a merely-backlogged batch
 * keeps the broadcast `sending` and re-enqueues with a longer cadence. A
 * `MAX_SWEEP_WINDOW_MS` wall-clock deadline bounds the retries so a permanently
 * stuck batch queue cannot re-enqueue without end (WR-09).
 *
 * Never persists or logs the raw receipt payload (T-05-22) — receipt ids and
 * statuses only.
 */
@Processor('push-receipts')
export class CheckReceiptsProcessor extends WorkerHost {
  private readonly logger = new Logger(CheckReceiptsProcessor.name);

  constructor(
    private prisma: PrismaService,
    private expoPush: ExpoPushService,
    @InjectQueue('push-batch') private pushBatchQueue: Queue,
    @InjectQueue('push-receipts') private pushReceiptQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<CheckReceiptsJob>): Promise<void> {
    const { broadcastId, sweepCount = 0 } = job.data;
    // Set once when the chain starts and carried through every re-enqueue so
    // the absolute ceiling is shared across the whole sweep (WR-09).
    const deadline = job.data.deadline ?? Date.now() + MAX_SWEEP_WINDOW_MS;

    const broadcast = await this.prisma.broadcast.findUnique({
      where: { id: broadcastId },
    });
    if (!broadcast) {
      this.logger.warn(`Broadcast ${broadcastId} not found — skipping sweep`);
      return;
    }

    await this.processReceipts(broadcastId);

    const remaining = await this.prisma.broadcastRecipient.findMany({
      where: { broadcastId },
      select: { status: true, receiptId: true, receiptCheckedAt: true },
    });
    const nonTerminal = remaining.filter(isNonTerminal);

    if (nonTerminal.length > 0) {
      if (sweepCount < MAX_SWEEPS) {
        await this.enqueueSweep(
          broadcastId,
          sweepCount + 1,
          SWEEP_DELAY_MS,
          deadline,
        );
      } else if (Date.now() >= deadline) {
        // Absolute ceiling reached — finalize regardless of queue state so a
        // permanently-backlogged batch queue cannot re-enqueue forever (WR-09).
        this.logger.warn(
          `Broadcast ${broadcastId} sweep deadline reached — forcing terminal`,
        );
        await this.forceTerminal(broadcastId);
      } else {
        const drained = await this.isBatchQueueDrained(broadcastId);
        if (!drained) {
          // Backlogged, not failed — keep `sending` and retry with a longer cadence.
          await this.enqueueSweep(
            broadcastId,
            sweepCount + 1,
            SWEEP_BACKOFF_MS,
            deadline,
          );
        } else {
          await this.forceTerminal(broadcastId);
        }
      }
    }

    await this.recomputeStatus(broadcastId);
  }

  private async processReceipts(broadcastId: string): Promise<void> {
    const sentRows = await this.prisma.broadcastRecipient.findMany({
      where: {
        broadcastId,
        status: 'sent',
        receiptId: { not: null },
        receiptCheckedAt: null,
      },
    });
    const withReceipt = sentRows.filter(
      (r): r is (typeof sentRows)[number] & { receiptId: string } =>
        r.receiptId !== null,
    );
    if (withReceipt.length === 0) return;

    const byReceiptId = new Map(withReceipt.map((r) => [r.receiptId, r]));
    const chunks = this.expoPush.chunkPushNotificationReceiptIds(
      withReceipt.map((r) => r.receiptId),
    );

    for (const chunk of chunks) {
      const receipts = await this.expoPush.getReceipts(chunk);
      for (const [receiptId, receipt] of Object.entries(receipts)) {
        const row = byReceiptId.get(receiptId);
        if (!row) continue;

        if (receipt.status === 'ok') {
          await this.prisma.broadcastRecipient.update({
            where: { id: row.id },
            data: { receiptCheckedAt: new Date() },
          });
        } else if (receipt.status === 'error') {
          if (receipt.details?.error === 'DeviceNotRegistered') {
            // Scope the prune to the recipient's user — a token can be
            // reassigned to another user between fan-out and this sweep, and
            // deleting by token alone would remove the new owner's active
            // registration (CR-01).
            await this.prisma.pushToken.deleteMany({
              where: { token: row.token, userId: row.userId },
            });
            await this.prisma.broadcastRecipient.update({
              where: { id: row.id },
              data: {
                status: 'pruned',
                error: receipt.details.error,
                receiptCheckedAt: new Date(),
              },
            });
          } else {
            await this.prisma.broadcastRecipient.update({
              where: { id: row.id },
              data: {
                status: 'failed',
                error:
                  receipt.message ?? receipt.details?.error ?? 'receipt error',
                receiptCheckedAt: new Date(),
              },
            });
          }
        }
        // No receipt returned for an id -> leave the row unresolved.
      }
    }
  }

  private async enqueueSweep(
    broadcastId: string,
    sweepCount: number,
    delay: number,
    deadline: number,
  ): Promise<void> {
    await this.pushReceiptQueue.add(
      'check-receipts',
      { broadcastId, sweepCount, deadline },
      {
        delay,
        attempts: 5,
        backoff: { type: 'exponential', delay: 60000 },
        removeOnComplete: true,
      },
    );
  }

  private async isBatchQueueDrained(broadcastId: string): Promise<boolean> {
    const jobs = await this.pushBatchQueue.getJobs([
      'waiting',
      'active',
      'delayed',
    ]);
    return !jobs.some(
      (j) => (j?.data as { broadcastId?: string })?.broadcastId === broadcastId,
    );
  }

  private async forceTerminal(broadcastId: string): Promise<void> {
    await this.prisma.broadcastRecipient.updateMany({
      where: { broadcastId, status: 'queued' },
      data: {
        status: 'failed',
        error: 'send-incomplete',
        receiptCheckedAt: new Date(),
      },
    });
    // A ticketed-but-unconfirmed row was accepted by Expo; a never-returned
    // receipt means the confirmation did not arrive (common under load), not
    // that delivery failed. Finalize it as delivered (`sent`) at cutoff so a
    // successfully-sent message is not misreported as failed (WR-05).
    await this.prisma.broadcastRecipient.updateMany({
      where: {
        broadcastId,
        status: 'sent',
        receiptId: { not: null },
        receiptCheckedAt: null,
      },
      data: {
        receiptCheckedAt: new Date(),
      },
    });
    this.logger.warn(
      `Broadcast ${broadcastId} sweep cutoff: queued rows marked failed, unconfirmed receipts finalized as delivered`,
    );
  }

  /**
   * Only finalizes `sent` when EVERY row is terminal AND `sent`. Any
   * non-terminal row keeps the broadcast in-progress (never `sent`).
   */
  private async recomputeStatus(broadcastId: string): Promise<void> {
    const rows = await this.prisma.broadcastRecipient.findMany({
      where: { broadcastId },
      select: { status: true, receiptId: true, receiptCheckedAt: true },
    });
    if (rows.length === 0) return;

    const sentCount = rows.filter((r) => r.status === 'sent').length;
    const anyNonTerminal = rows.some(isNonTerminal);

    let status: string;
    if (anyNonTerminal) {
      // A non-terminal row means delivery is still in flight. Keep the
      // broadcast `sending` (a non-terminal status) so the admin UI keeps
      // polling until it converges — reporting `partial` here would freeze the
      // still-active view (WR-04).
      status = 'sending';
    } else if (sentCount === rows.length) {
      status = 'sent';
    } else if (sentCount > 0) {
      status = 'partial';
    } else {
      status = 'failed';
    }

    await this.prisma.broadcast.updateMany({
      where: { id: broadcastId },
      data: { status, ...(status === 'sent' ? { sentAt: new Date() } : {}) },
    });
  }
}
