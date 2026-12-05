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
      broadcast: { create: jest.fn(), findUnique: jest.fn() },
      broadcastRecipient: {
        groupBy: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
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

  describe('findRecipients', () => {
    it('pages distinct users, aggregates device rows, and resolves display fields', async () => {
      prisma.broadcast.findUnique.mockResolvedValue({ id: 'b1' });
      prisma.broadcastRecipient.groupBy.mockImplementation((args: any) => {
        if (args.by[0] === 'status') {
          return Promise.resolve([
            { status: 'sent', _count: { _all: 2 } },
            { status: 'failed', _count: { _all: 1 } },
            { status: 'queued', _count: { _all: 1 } },
          ]);
        }
        if (args.skip !== undefined) {
          // Page of distinct users, ordered by most recent device activity.
          return Promise.resolve([
            {
              userId: 'u1',
              _max: { updatedAt: new Date('2026-01-02T00:00:00.000Z') },
            },
            {
              userId: 'u2',
              _max: { updatedAt: new Date('2026-01-01T00:00:00.000Z') },
            },
          ]);
        }
        return Promise.resolve([{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }]);
      });
      prisma.broadcastRecipient.findMany.mockResolvedValue([
        {
          userId: 'u1',
          status: 'sent',
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
        {
          userId: 'u1',
          status: 'failed',
          updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        },
        {
          userId: 'u2',
          status: 'queued',
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]);
      prisma.broadcastRecipient.count.mockResolvedValue(4);
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', firstname: 'Ada', lastname: 'Lovelace', username: 'ada' },
        { id: 'u2', firstname: 'Grace', lastname: 'Hopper', username: null },
      ]);

      const result = await service.findRecipients('b1', { page: 1, perPage: 10 } as any);

      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toMatchObject({
        userId: 'u1',
        firstname: 'Ada',
        lastname: 'Lovelace',
        username: 'ada',
        deviceCount: 2,
        counts: { queued: 0, sent: 1, failed: 1, pruned: 0 },
        lastUpdatedAt: '2026-01-02T00:00:00.000Z',
      });
      expect(result.data[1]).toMatchObject({
        userId: 'u2',
        username: null,
        deviceCount: 1,
        counts: { queued: 1, sent: 0, failed: 0, pruned: 0 },
      });
      expect(result.summary).toEqual({
        users: 3,
        devices: 4,
        sent: 2,
        failed: 1,
        pruned: 0,
        queued: 1,
      });
      expect(result.meta).toMatchObject({ total: 3, currentPage: 1, lastPage: 1 });
    });

    it('returns an empty page without querying delivery rows when no users exist', async () => {
      prisma.broadcast.findUnique.mockResolvedValue({ id: 'b1' });
      prisma.broadcastRecipient.groupBy.mockResolvedValue([]);
      prisma.broadcastRecipient.findMany.mockResolvedValue([]);
      prisma.broadcastRecipient.count.mockResolvedValue(0);
      prisma.user.findMany.mockResolvedValue([]);

      const result = await service.findRecipients('b1', { page: 1, perPage: 10 } as any);

      expect(result.data).toEqual([]);
      expect(result.summary).toEqual({
        users: 0,
        devices: 0,
        sent: 0,
        failed: 0,
        pruned: 0,
        queued: 0,
      });
      expect(result.meta).toMatchObject({
        total: 0,
        currentPage: 1,
        lastPage: 1,
        from: null,
        to: 0,
      });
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
