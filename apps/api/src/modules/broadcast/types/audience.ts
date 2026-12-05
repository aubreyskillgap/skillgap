import { Prisma } from '@skillgap/prisma';

/**
 * Phase 5 — broadcast audience segment vocabulary + pure predicate builders.
 *
 * Plan 05-01 OWNS the segment list/type; Plan 05-02 (this file) expands it with
 * the eligibility composition. All functions are pure (no Prisma client) so they
 * are unit-testable via structural comparison in `broadcast.service.spec.ts`.
 */
export const AUDIENCE_SEGMENTS = [
  'all',
  'openToContest',
  'onlineNow',
  'playersOnly',
] as const;

export type AudienceSegment = (typeof AUDIENCE_SEGMENTS)[number];

/** Expo push-token prefixes accepted by `Expo.isExpoPushToken`. */
export const EXPO_TOKEN_PREFIXES = [
  'ExpoPushToken[',
  'ExponentPushToken[',
] as const;

/**
 * Query-side half of `Expo.isExpoPushToken` validation (WARNING 4): the
 * `pushTokens` membership predicate only matches well-formed Expo tokens.
 */
export function wellFormedTokenWhere(): Prisma.PushTokenWhereInput {
  return {
    OR: EXPO_TOKEN_PREFIXES.map((prefix) => ({
      token: { startsWith: prefix },
    })),
  };
}

const SEGMENT_WHERE: Record<AudienceSegment, Prisma.UserWhereInput> = {
  all: {},
  openToContest: { openToContest: true },
  onlineNow: { isOnline: true },
  playersOnly: { roles: { some: { role: { name: 'user' } } } },
};

export function buildSegmentWhere(
  segment: AudienceSegment,
): Prisma.UserWhereInput {
  return SEGMENT_WHERE[segment] ?? {};
}

/**
 * Compose the null-safe base eligibility (D-05) with the segment predicate and
 * the explicit-pick union (D-01).
 *
 * The `OR: [{ status: null }, { status: { not: 'blocked' } }]` clause is
 * MANDATORY (review HIGH): `User.status` is `String?` and registration writes
 * `null`, so a bare `status: { not: 'blocked' }` compiles to `status <> 'blocked'`
 * and SQL drops every NULL row — nearly all production users.
 */
export function buildAudienceWhere(
  segment: AudienceSegment,
  pickedUserIds: string[] = [],
): Prisma.UserWhereInput {
  const segmentWhere = buildSegmentWhere(segment);
  const union: Prisma.UserWhereInput =
    pickedUserIds.length > 0
      ? { OR: [segmentWhere, { id: { in: pickedUserIds } }] }
      : segmentWhere;

  return {
    AND: [
      {
        deletedAt: null,
        OR: [{ status: null }, { status: { not: 'blocked' } }],
      },
      { pushTokens: { some: wellFormedTokenWhere() } },
      union,
    ],
  };
}

/** Single batch-sizing source (D-14): split `items` into ≤`size` groups. */
export function chunk<T>(items: T[], size = 100): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    groups.push(items.slice(i, i + size));
  }
  return groups;
}
