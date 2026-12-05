import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@skillgap/prisma';

/**
 * Compound keyset cursor for private-chat message history (D-06).
 *
 * History is ordered newest-first: `orderBy: [{ createdAt: 'desc' },
 * { id: 'desc' }]`. Prisma's built-in `cursor`/`skip: 1` only keys on a unique
 * field and misbehaves when the cursor row is hard-deleted (RESEARCH Pitfall 6),
 * so resumption is a hand-written lexicographic `OR` predicate over the
 * `(createdAt, id)` tuple.
 *
 * The cursor value is untrusted input crossing the client->API boundary: it is
 * Base64URL-decoded and strictly shape-validated, and every decoded value flows
 * through Prisma parameter binding - never string-interpolated.
 */
export interface MessageCursor {
  createdAt: string; // ISO 8601
  id: string;
}

/** Encode a cursor as Base64URL of its JSON form. */
export function encodeCursor(c: MessageCursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

/** Strict runtime shape guard for an untrusted decoded value. */
export function isMessageCursor(value: unknown): value is MessageCursor {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;

  if (typeof c.id !== 'string') return false;
  if (typeof c.createdAt !== 'string') return false;
  if (Number.isNaN(Date.parse(c.createdAt))) return false;
  return true;
}

/**
 * Decode and strictly validate a cursor. Any malformed, wrong-shape, or
 * undecodable input - including a syntactically valid cursor whose `createdAt`
 * is not a parseable date - becomes a 400, never a 500.
 */
export function decodeCursor(raw: string): MessageCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    // Untrusted input: never 500, never interpolate.
    throw new BadRequestException('Invalid cursor');
  }

  if (!isMessageCursor(parsed)) {
    throw new BadRequestException('Invalid cursor');
  }
  return parsed;
}

/**
 * Rows strictly OLDER than `cursor` under
 * `(createdAt DESC, id DESC)` - i.e. the next page of history.
 *
 * `(createdAt < cursor.createdAt)` OR
 * `(createdAt = cursor.createdAt AND id < cursor.id)`.
 */
export function buildKeysetWhere(
  cursor: MessageCursor,
): Prisma.PrivateMessageWhereInput {
  const date = new Date(cursor.createdAt);
  return {
    OR: [
      { createdAt: { lt: date } },
      { createdAt: date, id: { lt: cursor.id } },
    ],
  };
}
