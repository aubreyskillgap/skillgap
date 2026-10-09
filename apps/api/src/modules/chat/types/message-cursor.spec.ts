import { BadRequestException } from '@nestjs/common';
import {
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
  isMessageCursor,
} from './message-cursor';

/**
 * Unit proof for the private-chat keyset message-cursor contract (D-06).
 *
 * History order is newest-first: `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`,
 * so "the next page" is strictly-older-than the cursor on the `(createdAt, id)`
 * tuple. Untrusted input must map to a 400, never a 500.
 */
describe('message-cursor', () => {
  const validCursor = { createdAt: '2026-01-01T00:00:00.000Z', id: 'abc' };

  it('round-trips a well-formed cursor through encode/decode', () => {
    expect(decodeCursor(encodeCursor(validCursor))).toEqual(validCursor);
  });

  it('throws BadRequestException (400, never 500) for a non-cursor payload', () => {
    expect(() => decodeCursor('not-base64-json')).toThrow(BadRequestException);
  });

  it('throws BadRequestException for a syntactically valid but wrong-shape cursor', () => {
    const malformed = encodeCursor({ createdAt: 'x' } as unknown as {
      createdAt: string;
      id: string;
    });
    expect(() => decodeCursor(malformed)).toThrow(BadRequestException);
  });

  it('rejects a shape whose createdAt is not a parseable date', () => {
    const badDate = encodeCursor({ createdAt: 'not-a-date', id: 'abc' });
    expect(() => decodeCursor(badDate)).toThrow(BadRequestException);
    expect(isMessageCursor({ createdAt: 'not-a-date', id: 'abc' })).toBe(false);
    expect(isMessageCursor(validCursor)).toBe(true);
  });

  it('builds the strictly-older-than keyset predicate', () => {
    expect(buildKeysetWhere(validCursor)).toEqual({
      OR: [
        { createdAt: { lt: new Date('2026-01-01T00:00:00.000Z') } },
        {
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          id: { lt: 'abc' },
        },
      ],
    });
  });
});
