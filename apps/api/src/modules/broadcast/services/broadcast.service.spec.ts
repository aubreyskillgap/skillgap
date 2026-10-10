import { BadRequestException } from '@nestjs/common';
import { BroadcastService } from './broadcast.service';
import {
  buildAudienceWhere,
  buildSegmentWhere,
  chunk,
} from '../types/audience';

/**
 * Unit coverage for the pure audience predicate builders + service gates
 * (05-02 Task 3). Prisma/queue/Expo collaborators are mocked; the e2e suites
 * (`broadcast.audience.e2e-spec.ts`, `broadcast.authz.e2e-spec.ts`) prove the
 * same behavior against real Prisma + the HTTP layer.
 */
describe('BroadcastService (unit)', () => {
  let prisma: any;
  let pushQueue: any;
  let expoPushService: any;
  let service: BroadcastService;

  beforeEach(() => {
    prisma = {
      user: { findMany: jest.fn(), count: jest.fn() },
      broadcast: { create: jest.fn() },
    };
    pushQueue = { add: jest.fn() };
    expoPushService = { isExpoPushToken: jest.fn().mockReturnValue(true) };
    service = new BroadcastService(prisma, pushQueue, expoPushService);
  });

  describe('buildSegmentWhere', () => {
    it('returns the predicate for all four segments (D-02)', () => {
      expect(buildSegmentWhere('all')).toEqual({});
      expect(buildSegmentWhere('openToContest')).toEqual({ openToContest: true });
      expect(buildSegmentWhere('onlineNow')).toEqual({ isOnline: true });
      expect(buildSegmentWhere('playersOnly')).toEqual({
        roles: { some: { role: { name: 'user' } } },
      });
    });
  });

  describe('buildAudienceWhere', () => {
    it('composes null-safe eligibility + well-formed-token pre-filter + segment/pick union', () => {
      expect(buildAudienceWhere('all', ['u1', 'u2'])).toEqual({
        AND: [
          { deletedAt: null, OR: [{ status: null }, { status: { not: 'blocked' } }] },
          {
            pushTokens: {
              some: {
                OR: [
                  { token: { startsWith: 'ExpoPushToken[' } },
                  { token: { startsWith: 'ExponentPushToken[' } },
                ],
              },
            },
          },
          { OR: [{}, { id: { in: ['u1', 'u2'] } }] },
        ],
      });
    });

    it('keeps status:null users eligible (review HIGH regression guard)', () => {
      const where = buildAudienceWhere('all') as any;
      expect(where.AND[0].OR).toEqual([
        { status: null },
        { status: { not: 'blocked' } },
      ]);
    });
  });

  describe('chunk', () => {
    it('splits into ≤100 groups (D-14)', () => {
      expect(chunk(Array.from({ length: 100 }))).toHaveLength(1);
      const two = chunk(Array.from({ length: 101 }));
      expect(two).toHaveLength(2);
      expect(two[1]).toHaveLength(1);
    });
  });

  describe('resolveRecipients', () => {
    it('dedupes tokens and drops malformed ones (WARNING 4)', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', pushTokens: [{ token: 'ExpoPushToken[a]' }] },
        {
          id: 'u2',
          pushTokens: [{ token: 'ExpoPushToken[a]' }, { token: 'not-a-token' }],
        },
      ]);
      expoPushService.isExpoPushToken.mockImplementation((t: string) =>
        t.startsWith('Expo'),
      );

      const result = await service.resolveRecipients('all', []);
      expect(result).toEqual([{ userId: 'u1', token: 'ExpoPushToken[a]' }]);
    });
  });

  describe('create', () => {
    it('throws 400 before enqueue when zero recipients resolve (D-04)', async () => {
      prisma.user.count.mockResolvedValue(0);

      await expect(
        service.create('admin', {
          title: 't',
          body: 'b',
          segment: 'all',
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.broadcast.create).not.toHaveBeenCalled();
      expect(pushQueue.add).not.toHaveBeenCalled();
    });
  });
});
