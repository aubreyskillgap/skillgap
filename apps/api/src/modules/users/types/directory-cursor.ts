import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@skillgap/prisma';

/**
 * Compound keyset cursor for `GET /users/directory` (D-04/D-08).
 *
 * The directory is ordered by `isOnline DESC, openToContest DESC,
 * lastActiveAt DESC NULLS LAST, id ASC`. Prisma's built-in `cursor`/`skip:1`
 * only keys on a unique field, so resumption is a hand-written lexicographic
 * `OR` predicate over the tuple `(isOnline, openToContest, lastActiveAt, id)`.
 *
 * The cursor value is untrusted input crossing the client->API boundary: it is
 * Base64URL-decoded and strictly shape-validated, and every decoded value flows
 * through Prisma parameter binding - never string-interpolated.
 */
export interface DirectoryCursor {
  isOnline: boolean;
  openToContest: boolean;
  lastActiveAt: string | null; // ISO 8601, or null for the never-active tail
  id: string;
}

/** Encode a cursor as Base64URL of its JSON form. */
export function encodeCursor(c: DirectoryCursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

/** Strict runtime shape guard for an untrusted decoded value. */
function isDirectoryCursor(value: unknown): value is DirectoryCursor {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;

  if (typeof c.id !== 'string') return false;
  if (typeof c.isOnline !== 'boolean') return false;
  if (typeof c.openToContest !== 'boolean') return false;
  if (c.lastActiveAt !== null && typeof c.lastActiveAt !== 'string')
    return false;
  if (
    typeof c.lastActiveAt === 'string' &&
    Number.isNaN(Date.parse(c.lastActiveAt))
  ) {
    return false;
  }
  return true;
}

/**
 * Decode and strictly validate a cursor. Any malformed, wrong-shape, or
 * undecodable input - including a syntactically valid cursor whose
 * `lastActiveAt` is not a parseable date - becomes a 400, never a 500.
 */
export function decodeCursor(raw: string): DirectoryCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    // Untrusted input: never 500, never interpolate.
    throw new BadRequestException('Invalid cursor');
  }

  if (!isDirectoryCursor(parsed)) {
    throw new BadRequestException('Invalid cursor');
  }
  return parsed;
}

/**
 * Rows strictly AFTER `cursor` under
 * `(isOnline DESC, openToContest DESC, lastActiveAt DESC NULLS LAST, id ASC)`.
 *
 * `BoolFilter` supports only `equals`/`not` - there is no ordering operator on
 * booleans - so "after" on a DESC boolean is expressed as a literal `false`
 * branch, emitted only when the cursor value is `true`. The branch count is
 * therefore value-dependent (1-4); never assume a fixed count.
 */
export function buildKeysetWhere(
  cursor: DirectoryCursor,
): Prisma.UserWhereInput {
  const { isOnline: o, openToContest: c, lastActiveAt: a, id } = cursor;
  const date = a ? new Date(a) : null;

  // Same isOnline+openToContest bucket, ordered after the cursor on lastActiveAt:
  // - cursor date non-null: every non-null date < cursor, PLUS the entire NULL tail
  //   (omitting `null` here would drop the whole tail / skip rows).
  // - cursor date null: only NULL rows remain, ordered by id ASC; the id tiebreak
  //   keeps the cursor row from being re-emitted at the boundary.
  const sameBucketAfter: Prisma.UserWhereInput = date
    ? { OR: [{ lastActiveAt: { lt: date } }, { lastActiveAt: null }] }
    : { lastActiveAt: null, id: { gt: id } };

  const branches: Prisma.UserWhereInput[] = [];
  if (o) branches.push({ isOnline: false }); // smaller boolean sorts after under DESC
  if (c) branches.push({ isOnline: o, openToContest: false }); // same online, openToContest false
  branches.push({ isOnline: o, openToContest: c, ...sameBucketAfter });
  if (date) {
    branches.push({
      isOnline: o,
      openToContest: c,
      lastActiveAt: date,
      id: { gt: id },
    });
  }

  return { OR: branches };
}
