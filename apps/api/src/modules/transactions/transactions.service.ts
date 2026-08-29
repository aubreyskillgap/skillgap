import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { paginate } from 'src/common/utils/paginator';
import { SystemSettingsService } from '../system-settings/system-settings.service';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService, private settingsService: SystemSettingsService) {}

  async getAllTransactions(pagination: PaginationDto) {
    return paginate(this.prisma, 'transaction', {
      orderBy: { timestamp: 'desc' },
      include: { sender: true, receiver: true },
    }, pagination);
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

    return paginate(this.prisma, 'transaction', {
      where,
      orderBy: { timestamp: 'desc' },
      include: { sender: true, receiver: true },
    }, pagination);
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
    return this.prisma.transaction.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      orderBy: { timestamp: 'desc' },
      include: { sender: true, receiver: true },
    });
  }

  async getTransactionById(id: string) {
    const transaction = await this.prisma.transaction.findUnique({
      where: { id },
      include: { sender: true, receiver: true },
    });

    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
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
      maintenanceMessage: settings.maintenanceMessage,
    };
  }
}
