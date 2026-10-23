import { ExpoPushMessage } from 'expo-server-sdk';
import { SendBatchProcessor } from './send-batch.processor';

/**
 * Payload regression guard for the broadcast image.
 *
 * The website/API persistence path is covered elsewhere; what matters here is
 * that every outgoing Expo message carries the platform fields the device needs
 * to render an attached image:
 *   - Android: `channelId` pointing at the app's MAX-importance channel (not
 *     FCM's generic fallback channel) + `richContent.image`.
 *   - iOS: `mutableContent` triggers the app's Notification Service Extension
 *     (`apps/mobile/targets/notification-service`), which downloads the URL in
 *     `data.imageUrl` and attaches it to the notification.
 */
describe('SendBatchProcessor payload', () => {
  const imageUrl =
    'https://res.cloudinary.com/demo/image/upload/v1/image/broadcast.jpg';

  const buildProcessor = (broadcast: {
    id: string;
    title: string;
    body: string;
    imageUrl: string | null;
  }) => {
    const prisma = {
      broadcast: { findUnique: jest.fn().mockResolvedValue(broadcast) },
      broadcastRecipient: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'recipient-1',
            token: 'ExponentPushToken[test]',
            status: 'queued',
            userId: 'user-1',
          },
        ]),
        update: jest.fn().mockResolvedValue({}),
      },
      pushToken: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    const expoPush = {
      sendBatch: jest
        .fn()
        .mockResolvedValue([{ status: 'ok', id: 'receipt-1' }]),
    };

    return {
      processor: new SendBatchProcessor(prisma as never, expoPush as never),
      expoPush,
    };
  };

  const job = () =>
    ({
      data: {
        broadcastId: 'broadcast-1',
        recipientIds: ['recipient-1'],
        batchIndex: 0,
      },
    }) as never;

  it('sends the image plus Android channel and iOS mutable-content fields', async () => {
    const { processor, expoPush } = buildProcessor({
      id: 'broadcast-1',
      title: 'New contest!',
      body: 'Tap to join',
      imageUrl,
    });

    await processor.process(job());

    expect(expoPush.sendBatch).toHaveBeenCalledTimes(1);
    const messages = expoPush.sendBatch.mock.calls[0][0] as ExpoPushMessage[];
    expect(messages).toEqual([
      expect.objectContaining({
        to: 'ExponentPushToken[test]',
        title: 'New contest!',
        body: 'Tap to join',
        channelId: 'default',
        priority: 'high',
        mutableContent: true,
        richContent: { image: imageUrl },
        data: { broadcastId: 'broadcast-1', imageUrl },
      }),
    ]);
  });

  it('omits richContent when the broadcast has no image', async () => {
    const { processor, expoPush } = buildProcessor({
      id: 'broadcast-1',
      title: 'New contest!',
      body: 'Tap to join',
      imageUrl: null,
    });

    await processor.process(job());

    const messages = expoPush.sendBatch.mock.calls[0][0] as ExpoPushMessage[];
    expect(messages[0].richContent).toBeUndefined();
    expect(messages[0].channelId).toBe('default');
    expect(messages[0].data).toEqual({ broadcastId: 'broadcast-1' });
  });
});
