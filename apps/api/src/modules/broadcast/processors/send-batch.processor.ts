import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ExpoPushMessage } from 'expo-server-sdk';
import { PrismaService } from '../../../prisma/prisma.service';
import { ExpoPushService } from '../services/expo-push.service';

/**
 * `push-batch` queue consumer — sends one ≤100-token Expo request and maps the
 * returned tickets back onto the recipient rows by request-order index
 * (NOTF-01 / D-14). A DISTINCT queue from the dispatcher (BLOCKER 2).
 *
 * Transport failures are allowed to throw so BullMQ retries the batch.
 */
@Processor('push-batch', {
  concurrency: 4,
  limiter: { max: 5, duration: 1000 },
})
export class SendBatchProcessor extends WorkerHost {
  private readonly logger = new Logger(SendBatchProcessor.name);

  constructor(
    private prisma: PrismaService,
    private expoPush: ExpoPushService,
  ) {
    super();
  }

  async process(
    job: Job<{
      broadcastId: string;
      batchIndex: number;
      recipientIds: string[];
    }>,
  ): Promise<void> {
    const { broadcastId, batchIndex, recipientIds } = job.data;

    const broadcast = await this.prisma.broadcast.findUnique({
      where: { id: broadcastId },
    });
    if (!broadcast) {
      this.logger.warn(`Broadcast ${broadcastId} not found — skipping batch`);
      return;
    }

    const rows = await this.prisma.broadcastRecipient.findMany({
      where: { id: { in: recipientIds } },
    });
    // Preserve request order so `tickets[i]` maps to `recipients[i]`.
    const byId = new Map(rows.map((r) => [r.id, r]));
    const recipients = recipientIds
      .map((id) => byId.get(id))
      .filter((r): r is (typeof rows)[number] => Boolean(r));

    if (recipients.length === 0) return;

    const messages: ExpoPushMessage[] = recipients.map((r) => ({
      to: r.token,
      sound: 'default',
      title: broadcast.title,
      body: broadcast.body,
      ...(broadcast.imageUrl
        ? { richContent: { image: broadcast.imageUrl } }
        : {}),
      data: { broadcastId },
    }));

    const tickets = await this.expoPush.sendBatch(messages);

    for (let i = 0; i < recipients.length; i += 1) {
      const recipient = recipients[i];
      const ticket = tickets[i];
      if (!ticket) continue;

      if (ticket.status === 'ok') {
        await this.prisma.broadcastRecipient.update({
          where: { id: recipient.id },
          data: { status: 'sent', receiptId: ticket.id },
        });
      } else if (ticket.details?.error === 'DeviceNotRegistered') {
        await this.prisma.pushToken.deleteMany({
          where: { token: recipient.token },
        });
        await this.prisma.broadcastRecipient.update({
          where: { id: recipient.id },
          data: { status: 'pruned', error: ticket.details?.error ?? null },
        });
      } else {
        await this.prisma.broadcastRecipient.update({
          where: { id: recipient.id },
          data: {
            status: 'failed',
            error: ticket.message ?? ticket.details?.error ?? 'send failed',
          },
        });
      }
    }

    this.logger.log(
      `Broadcast ${broadcastId} batch ${batchIndex}: processed ${recipients.length} recipient(s)`,
    );
  }
}
