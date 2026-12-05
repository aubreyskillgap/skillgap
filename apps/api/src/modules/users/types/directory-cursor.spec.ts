import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@skillgap/prisma';
import {
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
  type DirectoryCursor,
} from './directory-cursor';

/**
 * Pure unit coverage for the compound keyset cursor contract (USERS-01/USERS-03,
 * D-04/D-08). No DB and no network: the NULL-aware predicate builder and the
 * untrusted-input decoder are proven in isolation before any endpoint consumes
 * them (03-RESEARCH Pattern 1).
 */

const baseCursor: DirectoryCursor = {
  isOnline: true,
  openToContest: true,
  lastActiveAt: '2026-01-01T00:00:00.000Z',
  id: '11111111-1111-1111-1111-111111111111',
};

type Branch = Record<string, unknown>;

function branches(where: Prisma.UserWhereInput): Branch[] {
  return ((where as { OR?: Branch[] }).OR ?? []) as Branch[];
}

/** Collect every boolean-typed condition object anywhere in the predicate. */
function booleanConditions(node: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const visit = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    for (const [key, value] of Object.entries(n as Record<string, unknown>)) {
      if (
        (key === 'isOnline' || key === 'openToContest') &&
        value !== null &&
        typeof value === 'object'
      ) {
        found.push({ [key]: value });
      }
      visit(value);
    }
  };
  visit(node);
  return found;
}

describe('directory keyset cursor', () => {
  describe('buildKeysetWhere', () => {
    it('emits the smaller-boolean branch and the same-online/false-open branch for a true/true cursor', () => {
      const where = buildKeysetWhere(baseCursor);
      const list = branches(where);

      // (1) a smaller boolean sorts after under DESC — literal false, no ordering op
      expect(list.some((b) => b.isOnline === false && !('openToContest' in b))).toBe(true);
      // (2) same online, openToContest false
      expect(list.some((b) => b.isOnline === true && b.openToContest === false)).toBe(true);
    });

    it('includes the NULL tail in the same-bucket branch when the cursor date is non-null', () => {
      const where = buildKeysetWhere(baseCursor);
      const sameBucket = branches(where).find(
        (b) => b.isOnline === true && b.openToContest === true && Array.isArray(b.OR),
      ) as { OR?: unknown[] } | undefined;

      expect(sameBucket).toBeDefined();
      const nested = (sameBucket?.OR ?? []) as Branch[];
      // The null tail is never dropped ...
      expect(nested.some((c) => 'lastActiveAt' in c && c.lastActiveAt === null)).toBe(true);
      // ... and the non-null tail uses a real Date on the `lt` side.
      expect(
        nested.some((c) => (c.lastActiveAt as { lt?: unknown } | undefined)?.lt instanceof Date),
      ).toBe(true);
    });

    it('emits exactly ONE branch (with the id tiebreak) for a false/false null cursor', () => {
      const where = buildKeysetWhere({
        isOnline: false,
        openToContest: false,
        lastActiveAt: null,
        id: 'cursor-id',
      });
      const list = branches(where);

      expect(list).toHaveLength(1);
      expect(list[0]).toEqual({
        isOnline: false,
        openToContest: false,
        lastActiveAt: null,
        id: { gt: 'cursor-id' },
      });
    });

    it('emits exactly TWO branches for a false/true null cursor', () => {
      const where = buildKeysetWhere({
        isOnline: false,
        openToContest: true,
        lastActiveAt: null,
        id: 'cursor-id',
      });

      expect(branches(where)).toHaveLength(2);
    });

    it('produces a Prisma.UserWhereInput with no ordering operator on a boolean field', () => {
      // Compile-level proof: a non-Prisma-valid predicate would not typecheck.
      const where: Prisma.UserWhereInput = buildKeysetWhere(baseCursor);

      for (const condition of booleanConditions(where)) {
        for (const field of Object.keys(condition)) {
          const value = condition[field] as Record<string, unknown>;
          expect(value.lt).toBeUndefined();
          expect(value.gt).toBeUndefined();
          expect(value.lte).toBeUndefined();
          expect(value.gte).toBeUndefined();
        }
      }
    });
  });

  describe('decodeCursor', () => {
    it('round-trips a cursor with a non-null ISO lastActiveAt', () => {
      expect(decodeCursor(encodeCursor(baseCursor))).toEqual(baseCursor);
    });

    it('round-trips the null lastActiveAt case', () => {
      const cursor: DirectoryCursor = { ...baseCursor, lastActiveAt: null };
      expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    });

    it('rejects non-base64url garbage with 400', () => {
      expect(() => decodeCursor('!!!not-base64!!!')).toThrow(BadRequestException);
    });

    it('rejects a wrong-shape JSON payload with 400', () => {
      const raw = Buffer.from(JSON.stringify({ hello: 'world' })).toString('base64url');
      expect(() => decodeCursor(raw)).toThrow(BadRequestException);
    });

    it('rejects a cursor with wrong field types with 400', () => {
      const raw = Buffer.from(
        JSON.stringify({ isOnline: 'true', openToContest: true, lastActiveAt: null, id: 'x' }),
      ).toString('base64url');
      expect(() => decodeCursor(raw)).toThrow(BadRequestException);
    });

    it('rejects a valid-shape cursor whose lastActiveAt is not a parseable date', () => {
      const raw = Buffer.from(
        JSON.stringify({
          isOnline: false,
          openToContest: true,
          lastActiveAt: 'garbage',
          id: 'abc',
        }),
      ).toString('base64url');
      expect(() => decodeCursor(raw)).toThrow(BadRequestException);
    });
  });
});
