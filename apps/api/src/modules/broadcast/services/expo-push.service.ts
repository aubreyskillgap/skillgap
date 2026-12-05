import { Injectable } from '@nestjs/common';
import { Expo, ExpoPushMessage, ExpoPushReceiptId } from 'expo-server-sdk';

/**
 * Thin wrapper around the Expo push SDK. This is the single mockable boundary
 * for outbound Expo calls (RESEARCH Pitfall 5) — do NOT call `new Expo()`
 * anywhere else in the broadcast module.
 */
@Injectable()
export class ExpoPushService {
  private expo = new Expo();

  sendBatch(messages: ExpoPushMessage[]) {
    return this.expo.sendPushNotificationsAsync(messages);
  }

  chunkPushNotifications(messages: ExpoPushMessage[]) {
    return this.expo.chunkPushNotifications(messages);
  }

  getReceipts(ids: ExpoPushReceiptId[]) {
    return this.expo.getPushNotificationReceiptsAsync(ids);
  }

  chunkPushNotificationReceiptIds(ids: ExpoPushReceiptId[]) {
    return this.expo.chunkPushNotificationReceiptIds(ids);
  }

  isExpoPushToken(token: string): boolean {
    return Expo.isExpoPushToken(token);
  }
}
