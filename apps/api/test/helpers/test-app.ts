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

/**
 * Boots the Nest application exactly as `main.ts` does (global prefix, URI
 * versioning, ValidationPipe, ClassSerializerInterceptor, TransformInterceptor),
 * with external side-effecting providers overridden and the Redis WebSocket
 * adapter intentionally omitted. Without this the routes 404 and bodies are
 * unwrapped (Pitfall 9).
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(NotificationsService)
    .useValue({ create: jest.fn() })
    .overrideProvider(MailService)
    .useValue({ queueMail: jest.fn() })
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
