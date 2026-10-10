import { Test } from '@nestjs/testing';
import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { TransformInterceptor } from '../../src/common/interceptors/transform.interceptor';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { MailService } from '../../src/modules/mail/mail.service';
import { ExpoPushService } from '../../src/modules/broadcast/services/expo-push.service';

/**
 * Boots the Nest application exactly as `main.ts` does (global prefix, URI
 * versioning, ValidationPipe, ClassSerializerInterceptor, TransformInterceptor),
 * with external side-effecting providers overridden and the Redis WebSocket
 * adapter intentionally omitted. Without this the routes 404 and bodies are
 * unwrapped (Pitfall 9).
 *
 * `options.notificationsService` / `options.mailService` replace the default
 * stubs for specs that need to observe what the real read paths or the outbound
 * notification/mail fan-out did. The defaults are deliberately minimal -- they
 * exist only to stop the Expo send and the socket emit in `create`, and the
 * real queue in `queueMail` -- so `findAll`/`findAllGlobal` are absent from the
 * default notification stub and any route using them answers 500 under the
 * default harness.
 */
export async function createTestApp(
  options: {
    notificationsService?: Record<string, unknown>;
    mailService?: Record<string, unknown>;
    expoPushService?: Record<string, unknown>;
  } = {},
): Promise<INestApplication> {
  // Default fake Expo boundary (RESEARCH Pitfall 5): specs inject a fake instead
  // of monkey-patching the ESM `expo-server-sdk` stub. `isExpoPushToken: () => true`
  // keeps the Plan 05-03 registration guard passing under the harness.
  const defaultExpoPushService = {
    sendBatch: jest.fn().mockResolvedValue([]),
    chunkPushNotifications: (messages: unknown[]) => [messages],
    chunkPushNotificationReceiptIds: (ids: unknown[]) => [ids],
    getReceipts: jest.fn().mockResolvedValue({}),
    isExpoPushToken: () => true,
  };

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(NotificationsService)
    .useValue(options.notificationsService ?? { create: jest.fn() })
    .overrideProvider(MailService)
    .useValue(options.mailService ?? { queueMail: jest.fn() })
    .overrideProvider(ExpoPushService)
    .useValue(options.expoPushService ?? defaultExpoPushService)
    .compile();

  const app = moduleRef.createNestApplication({ rawBody: true });

  app.setGlobalPrefix('api'); // mirror main.ts:25
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  // Mirror main.ts:37-38 — ClassSerializerInterceptor MUST precede TransformInterceptor.
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalInterceptors(new TransformInterceptor(app.get(Reflector)));

  await app.init();
  return app;
}
