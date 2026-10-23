import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ExpoPushMessage } from 'expo-server-sdk';
import { PrismaService } from '../../../prisma/prisma.service';
import { ExpoPushService } from '../services/expo-push.service';

interface SendBatchJob {
  broadcastId: string;
  recipientIds: string[];
  batchIndex: number;
}

/**
 * `push-batch` queue consumer — sends one ≤100-token Expo request and maps the
 * returned tickets back onto the recipient rows by request-order index
 * (NOTF-01 / D-14). A DISTINCT queue from the dispatcher (BLOCKER 2).
 *
 * Retries are idempotent: rows already terminal-success (`sent`/`pruned`) are
 * skipped so a retried or late batch never re-sends a delivered token.
 * Transport failures throw so BullMQ retries; the `@OnWorkerEvent('failed')`
 * handler marks the batch's still-`queued` rows `failed` on the final attempt so
 * no row is left permanently `queued` (review MEDIUM).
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

  async process(job: Job<SendBatchJob>): Promise<void> {
    const { broadcastId, recipientIds, batchIndex } = job.data;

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

    // Preserve request order so `tickets[i]` maps to `recipients[i]`, and skip
    // ONLY terminal-success rows (`sent`/`pruned`) so a late/in-flight batch does
    // not silently no-op a row a receipt sweep may have terminalized.
    const byId = new Map(rows.map((r) => [r.id, r]));
    const recipients = recipientIds
      .map((id) => byId.get(id))
      .filter(
        (r): r is (typeof rows)[number] =>
          Boolean(r) && r.status !== 'sent' && r.status !== 'pruned',
      );

    if (recipients.length === 0) return;

    const messages: ExpoPushMessage[] = recipients.map((r) => ({
      to: r.token,
      sound: 'default',
      title: broadcast.title,
      body: broadcast.body,
      // Android: route to the MAX-importance channel the app registers in
      // `registerForPushNotificationsAsync()` (apps/mobile/app/_layout.tsx).
      // Without an explicit channelId, FCM falls back to its generic
      // `fcm_fallback_notification_channel` ("Miscellaneous", importance 3)
      // instead of the app's own channel.
      channelId: 'default',
      // High priority lets FCM deliver while the device is in Doze. The default
      // (normal) priority can be deferred until the next maintenance window,
      // which is why a broadcast could arrive many minutes late.
      priority: 'high',
      // iOS: lets a Notification Service Extension mutate the payload, which is
      // what attaches `richContent.image` on iOS. This app ships no NSE yet, so
      // iOS still renders text only.
      mutableContent: true,
      // Android renders `richContent.image` only as a `largeIcon` thumbnail in
      // expo-notifications (SDK 54 hard-codes BigTextStyle, so no
      // BigPictureStyle banner). iOS requires an NSE for any image at all.
      ...(broadcast.imageUrl
        ? { richContent: { image: broadcast.imageUrl } }
        : {}),
      // iOS Notification Service Extension reads the image from the custom data
      // payload (Expo's `richContent` is Android-only). Android ignores it.
      data: {
        broadcastId,
        ...(broadcast.imageUrl ? { imageUrl: broadcast.imageUrl } : {}),
      },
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
        // Scope the prune to the recipient's user: `PushToken.token` is globally
        // unique and can be reassigned to a new owner (device hand-off), so
        // deleting by token alone can remove a different user's active
        // registration (CR-01).
        await this.prisma.pushToken.deleteMany({
          where: { token: recipient.token, userId: recipient.userId },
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

  /**
   * Final-attempt failure handler: a batch that exhausts its attempts must not
   * leave its recipients stuck `queued` (non-terminal), or the broadcast could
   * finalize `sent` while part of the audience was never delivered.
   */
  @OnWorkerEvent('failed')
  async onFailed(job: Job<SendBatchJob>, error: Error): Promise<void> {
    const attempts = job.opts?.attempts ?? 1;
    if (job.attemptsMade < attempts) return; // will be retried

    const { broadcastId, recipientIds, batchIndex } = job.data;
    const result = await this.prisma.broadcastRecipient.updateMany({
      where: { id: { in: recipientIds }, status: 'queued' },
      data: { status: 'failed', error: 'send-batch exhausted' },
    });

    this.logger.warn(
      `Broadcast ${broadcastId} batch ${batchIndex} exhausted after ${attempts} attempt(s); marked ${result.count} recipient(s) failed`,
    );
    void error;
  }
}
