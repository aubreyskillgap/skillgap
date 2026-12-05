import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@skillgap/prisma';

/**
 * Compound keyset cursor for `GET /chat/conversations` (D-06 / OQ-5).
 *
 * The list is ordered most-recent-first: `orderBy: [{ lastMessageAt: 'desc' },
 * { id: 'desc' }]`. Mirrors `message-cursor.ts` narrowed to the
 * `(lastMessageAt, id)` 2-tuple: a hand-written lexicographic `OR` predicate
 * (never Prisma's built-in `cursor`), with untrusted input strictly validated
 * to a 400 (never a 500).
 */
export interface ConversationCursor {
  lastMessageAt: string; // ISO 8601
  id: string;
}

/** Encode a cursor as Base64URL of its JSON form. */
export function encodeConversationCursor(c: ConversationCursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

/** Strict runtime shape guard for an untrusted decoded value. */
export function isConversationCursor(
  value: unknown,
): value is ConversationCursor {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;

  if (typeof c.id !== 'string') return false;
  if (typeof c.lastMessageAt !== 'string') return false;
  if (Number.isNaN(Date.parse(c.lastMessageAt))) return false;
  return true;
}

/**
 * Decode and strictly validate a conversation cursor. Any malformed,
 * wrong-shape, or undecodable input - including a syntactically valid cursor
 * whose `lastMessageAt` is not a parseable date - becomes a 400, never a 500.
 */
export function decodeConversationCursor(raw: string): ConversationCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException('Invalid cursor');
  }

  if (!isConversationCursor(parsed)) {
    throw new BadRequestException('Invalid cursor');
  }
  return parsed;
}

/**
 * Rows strictly AFTER `cursor` under `(lastMessageAt DESC, id DESC)`.
 */
export function buildConversationKeysetWhere(
  cursor: ConversationCursor,
): Prisma.ConversationWhereInput {
  const date = new Date(cursor.lastMessageAt);
  return {
    OR: [
      { lastMessageAt: { lt: date } },
      { lastMessageAt: date, id: { lt: cursor.id } },
    ],
  };
}
