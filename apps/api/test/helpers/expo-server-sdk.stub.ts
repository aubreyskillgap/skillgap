/**
 * Minimal CommonJS-safe stub for `expo-server-sdk`, which ships as ESM and cannot
 * be parsed by Jest's default transform. The real NotificationsService is replaced
 * by an override in `createTestApp()`, so these methods are never exercised.
 */
export class Expo {
  static isExpoPushToken(_token: string): boolean {
    return false;
  }

  chunkPushNotifications(messages: any[]): any[][] {
    return [messages];
  }

  async sendPushNotificationsAsync(_chunk: any[]): Promise<any[]> {
    return [];
  }
}

export type ExpoPushMessage = any;

export default Expo;
