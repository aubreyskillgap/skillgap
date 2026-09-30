import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { paginate } from 'src/common/utils/paginator';
import { SystemSettingsService } from '../system-settings/system-settings.service';

/** Null-safe money coercion: `null`/`undefined` -> `null`, never `NaN`. */
function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

/**
 * Convert Prisma `Decimal` money fields to JSON numbers at the API edge (OQ-2, D-20).
 *
 * `Decimal.js#toJSON()` yields a string (`"95"`), which is inconsistent with the
 * existing numeric `amount` and breaks client arithmetic. Apply this to every
 * transaction-facing response so `fee`/`netAmount` are always numbers (or `null`
 * for rows that carry no fee). It is a pure, unit-testable mapper.
 *
 * The input is constrained to `object` rather than to a shape carrying
 * `fee`/`netAmount`: the generated client's inferred payload for a `select`
 * that only names relations omits the scalar fields, so a weak-type constraint
 * here rejected the very rows this mapper exists to convert. The cast below is
 * local and total — it only widens the view of two fields.
 */
export function serializeTransaction<T extends object>(
  transaction: T,
): T & { fee: number | null; netAmount: number | null } {
  const row = transaction as { fee?: unknown; netAmount?: unknown };
  return {
    ...transaction,
    fee: toNumberOrNull(row.fee),
    netAmount: toNumberOrNull(row.netAmount),
  };
}

/**
 * CR-05: explicit party projection for every transaction read path.
 *
 * `include: { sender: true, receiver: true }` materialises the ENTIRE `User`
 * row into the response — `password` (the hash), `pin` (the transaction PIN),
 * `phone`, `email` and `balance` — for both parties of every transaction. No
 * client reads any of those fields off a transaction, so the projection is
 * narrowed to the identity fields the UI actually renders.
 *
 * Relation selections are nested under `select` in the `prisma-client`
 * generator, and `satisfies` (rather than `as const`) keeps the literal `true`
 * types Prisma needs while still checking against the generated client.
 */
const PARTY_SELECT = {
  select: {
    id: true,
    username: true,
    firstname: true,
    lastname: true,
    image: true,
  },
} satisfies Prisma.UserDefaultArgs;

/**
 * The full transaction projection.
 *
 * Every scalar is listed EXPLICITLY. A `select` that names only relations does
 * NOT imply the scalar fields in the `prisma-client` generator — verified
 * against the generated client, which returns just `{ sender, receiver }` and
 * drops `id`, `amount`, `fee`, `netAmount`, `status` and the rest. Relying on
 * the implicit scalars would have emptied every transaction row.
 *
 * `notifications` is deliberately absent: the previous `include` did not fetch
 * it either, so this preserves the response shape while narrowing the parties.
 */
const TRANSACTION_SELECT = {
  id: true,
  senderId: true,
  receiverId: true,
  amount: true,
  bankName: true,
  status: true,
  type: true,
  reference: true,
  paymentReference: true,
  fee: true,
  netAmount: true,
  timestamp: true,
  metadata: true,
  sender: PARTY_SELECT,
  receiver: PARTY_SELECT,
} satisfies Prisma.TransactionSelect;

/** Owner-or-manager scope for a single-transaction read. */
export interface TransactionReadScope {
  requesterId: string;
  canManage: boolean;
}

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService, private settingsService: SystemSettingsService) {}

  async getAllTransactions(pagination: PaginationDto) {
    const result = await paginate<any>(this.prisma, 'transaction', {
      orderBy: { timestamp: 'desc' },
      select: TRANSACTION_SELECT,
    }, pagination);
    return { ...result, data: result.data.map((t) => serializeTransaction(t)) };
  }

  async getMyTransactions(userId: string, pagination: PaginationDto) {
    const { type, month, category, startDate, endDate } = pagination;

    const where: any = {
      OR: [{ senderId: userId }, { receiverId: userId }],
    };

    if (type) {
      where.type = type;
    }

    if (startDate || endDate) {
      where.timestamp = {};
      if (startDate) where.timestamp.gte = new Date(startDate);
      if (endDate) where.timestamp.lte = new Date(endDate);
    } else if (month) {
      const [year, mon] = month.split('-').map(Number);
      const start = new Date(year, mon - 1, 1);
      const end = new Date(year, mon, 0, 23, 59, 59, 999);
      where.timestamp = {
        gte: start,
        lte: end,
      };
    }

    if (category) {
      if (category === 'contest') {
        where.OR = [
          { type: { in: ['escrow_hold', 'escrow_refund', 'settlement'] } },
          { metadata: { path: ['action'], string_contains: 'CONTEST' } },
        ];
        // Re-apply user filter because we just overwrote where.OR
        where.AND = [{ OR: [{ senderId: userId }, { receiverId: userId }] }];
      } else if (category === 'inflow') {
        where.AND = [
          { receiverId: userId },
          { type: { in: ['deposit', 'escrow_refund', 'settlement', 'transfer'] } },
        ];
      } else if (category === 'outflow') {
        where.AND = [
          { senderId: userId },
          { type: { in: ['withdrawal', 'escrow_hold', 'transfer'] } },
        ];
      }
    }

    const result = await paginate<any>(this.prisma, 'transaction', {
      where,
      orderBy: { timestamp: 'desc' },
      select: TRANSACTION_SELECT,
    }, pagination);
    return { ...result, data: result.data.map((t) => serializeTransaction(t)) };
  }

  async getMyTransactionStats(userId: string, month?: string, startDate?: string, endDate?: string) {
    let start: Date;
    let end: Date;

    if (startDate || endDate) {
      if (startDate) start = new Date(startDate);
      if (endDate) end = new Date(endDate);
    } else if (month) {
      const [year, mon] = month.split('-').map(Number);
      start = new Date(year, mon - 1, 1);
      end = new Date(year, mon, 0, 23, 59, 59, 999);
    }

    const where: any = {
      OR: [{ senderId: userId }, { receiverId: userId }],
      status: { in: ['success', 'successful'] },
    };

    if (start || end) {
      where.timestamp = {};
      if (start) where.timestamp.gte = start;
      if (end) where.timestamp.lte = end;
    }

    const transactions = await this.prisma.transaction.findMany({ where });

    let inflow = 0;
    let outflow = 0;

    transactions.forEach((t) => {
      // Inflow check
      if (t.receiverId === userId) {
        if (['deposit', 'escrow_refund', 'settlement', 'transfer'].includes(t.type || '')) {
          inflow += t.amount;
        }
      }
      // Outflow check
      if (t.senderId === userId) {
        if (['withdrawal', 'escrow_hold', 'transfer'].includes(t.type || '')) {
          outflow += t.amount;
        }
      }
    });

    return { inflow, outflow };
  }

  async getUserTransactions(userId: string) {
    const transactions = await this.prisma.transaction.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      orderBy: { timestamp: 'desc' },
      select: TRANSACTION_SELECT,
    });
    return transactions.map((t) => serializeTransaction(t));
  }

  /**
   * CR-05: the ownership predicate is part of the query itself, not a check
   * performed before it, so a foreign id matches zero rows and is reported as
   * 404 — indistinguishable from a missing one, with no enumeration and no
   * read-then-authorize window.
   */
  async getTransactionById(id: string, scope?: TransactionReadScope) {
    const transaction = await this.prisma.transaction.findFirst({
      where: {
        id,
        ...(scope && !scope.canManage
          ? { OR: [{ senderId: scope.requesterId }, { receiverId: scope.requesterId }] }
          : {}),
      },
      select: TRANSACTION_SELECT,
    });

    if (!transaction) throw new NotFoundException('Transaction not found');
    return serializeTransaction(transaction);
  }

  async getTransactionInfo() {
    const settings = await this.settingsService.getSettings();
    return {
      minStake: settings.minStake,
      minDepositAmount: settings.minDeposit,
      maxDepositAmount: settings.maxDeposit,
      minTransfer: settings.minTransfer,
      maxTransfer: settings.maxTransfer,
      currency: settings.currency,
      currencyCode: settings.currencyCode,
      feePercentage: settings.platformCommission, // keeping original key backward compatible
      transferFeePercentage: settings.transferCommission,
      refereePercentage: settings.refereeCommission,
      minWithdrawalAmount: settings.minWithdrawal,
      maxWithdrawalAmount: settings.maxWithdrawal,
      withdrawFeePercentage: settings.withdrawCommission, // NEW additive (D-04)
      withdrawFeeType: settings.withdrawCommissionType, // NEW additive ('percentage' | 'fixed')
      maintenanceMessage: settings.maintenanceMessage,
    };
  }
}
