import { Prisma } from '@skillgap/prisma';
import { serializeTransaction } from './transactions.service';

/**
 * C1-04: a build/compile check cannot prove that `fee`/`netAmount` leave the API
 * as JSON numbers rather than Decimal strings. These assertions do.
 */
describe('serializeTransaction (Decimal -> JSON number at the API edge)', () => {
  it('converts Decimal-like fee/netAmount to numbers', () => {
    const row = {
      id: 't1',
      amount: 100,
      fee: { toString: () => '95.00' },
      netAmount: { toString: () => '10.50' },
    };

    const result = serializeTransaction(row);

    expect(typeof result.fee).toBe('number');
    expect(typeof result.netAmount).toBe('number');
    expect(result.fee).toBe(95);
    expect(result.netAmount).toBe(10.5);
  });

  it('converts a real Prisma.Decimal to a JSON number', () => {
    const row = {
      id: 't2',
      fee: new Prisma.Decimal('95.00'),
      netAmount: new Prisma.Decimal('10.50'),
    };

    const result = serializeTransaction(row);

    expect(typeof result.fee).toBe('number');
    expect(result.fee).toBe(95);
    expect(result.netAmount).toBe(10.5);
  });

  it('passes null/undefined through as null (never NaN)', () => {
    const result = serializeTransaction({ id: 't3', fee: null, netAmount: undefined });

    expect(result.fee).toBeNull();
    expect(result.netAmount).toBeNull();
  });

  it('is JSON-serializable to a number, not a Decimal string', () => {
    const result = serializeTransaction({
      fee: { toString: () => '95.00' },
      netAmount: { toString: () => '10.50' },
    });

    const roundTripped = JSON.parse(JSON.stringify(result));
    expect(typeof roundTripped.fee).toBe('number');
    expect(roundTripped.fee).toBe(95);
    expect(roundTripped.fee).not.toBe('95');
    expect(typeof roundTripped.netAmount).toBe('number');
    expect(roundTripped.netAmount).toBe(10.5);
  });

  it('preserves every other field untouched', () => {
    const result = serializeTransaction({
      id: 't4',
      amount: 42,
      status: 'success',
      type: 'withdrawal',
      fee: null,
      netAmount: null,
    });

    expect(result.id).toBe('t4');
    expect(result.amount).toBe(42);
    expect(result.status).toBe('success');
    expect(result.type).toBe('withdrawal');
  });
});
