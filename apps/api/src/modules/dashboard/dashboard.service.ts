import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PresenceService } from '../events/presence.service';
import { EventsGateway } from '../events/events.gateway';
import { isoToCountryName } from '../../common/utils/country';
import { countableContestParticipationWhere } from '../../common/utils/contest-count';
import {
  DEFAULT_ADMIN_PERMISSION,
  ensureDefaultAdminPermission,
} from '../roles/roles.service';
import * as argon from 'argon2';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async getSummary(
    period: 'weekly' | 'monthly' | 'yearly' = 'weekly',
    year?: number,
    month?: number,
    week?: number,
  ) {
    const now = new Date();
    const startDate = new Date(now);

    if (period === 'monthly') {
      startDate.setMonth(now.getMonth() - 1);
    } else if (period === 'yearly') {
      startDate.setFullYear(now.getFullYear() - 1);
    } else {
      // Default to weekly: Start of the current week (assuming Monday as start of week)
      const day = startDate.getDay() || 7;
      if (day !== 1) {
        startDate.setDate(startDate.getDate() - (day - 1));
      }
    }
    startDate.setHours(0, 0, 0, 0);

    // 1. STATS
    const [
      totalPlayers,
      playersInPeriod,
      totalReferees,
      refereesInPeriod,
      totalDisputes,
      disputesInPeriod,
    ] = await Promise.all([
      // Total players (role 'user')
      this.prisma.user.count({
        where: { roles: { some: { role: { name: 'user' } } } },
      }),
      // Players joined in period
      this.prisma.user.count({
        where: {
          roles: { some: { role: { name: 'user' } } },
          createdAt: { gte: startDate },
        },
      }),
      // Total referees (users who have refereed at least one contest)
      this.prisma.user.count({
        where: { refereeContests: { some: {} } },
      }),
      // Referees who started refereeing in period
      this.prisma.user.count({
        where: { refereeContests: { some: { createdAt: { gte: startDate } } } },
      }),
      // Total disputes
      this.prisma.dispute.count(),
      // Disputes in period
      this.prisma.dispute.count({
        where: { createdAt: { gte: startDate } },
      }),
    ]);

    // 2. LEADERBOARD (By Earnings - Always Weekly as per previous rule)
    // Find earnings from winning contests this week
    const nowForWeekly = new Date();
    const startOfWeek = new Date(nowForWeekly);
    const dayOfWeek = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    if (dayOfWeek !== 1) {
      startOfWeek.setDate(startOfWeek.getDate() - (dayOfWeek - 1));
    }

    const weeklyEarnings = await this.prisma.transaction.groupBy({
      by: ['receiverId'],
      where: {
        type: 'settlement',
        timestamp: { gte: startOfWeek },
        metadata: {
          path: ['action'],
          equals: 'WON_CONTEST',
        },
      },
      _sum: {
        amount: true,
      },
      orderBy: {
        _sum: {
          amount: 'desc',
        },
      },
      take: 8,
    });

    const topWinnerIds = weeklyEarnings.map((e) => e.receiverId);
    const earningsMap = new Map(
      weeklyEarnings.map((e) => [e.receiverId, e._sum.amount || 0]),
    );

    // If we have fewer than 8 winners, fill with other active players (score 0)
    let finalUserIds = [...topWinnerIds];
    if (finalUserIds.length < 8) {
      const additionalUsers = await this.prisma.user.findMany({
        where: {
          id: { notIn: finalUserIds },
          roles: { some: { role: { name: 'user' } } },
          deletedAt: null,
        },
        select: { id: true },
        take: 8 - finalUserIds.length,
        orderBy: { lastActiveAt: 'desc' },
      });
      finalUserIds = [...finalUserIds, ...additionalUsers.map((u) => u.id)];
    }

    let leaderboard = [];
    if (finalUserIds.length > 0) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: finalUserIds } },
        select: {
          id: true,
          firstname: true,
          lastname: true,
          image: true,
          username: true,
        },
      });

      // Maintain the order (winners first by amount, then others)
      leaderboard = finalUserIds.map((id) => {
        const user = users.find((u) => u.id === id);
        return {
          id: user?.id,
          name: `${user?.firstname} ${user?.lastname}`,
          handle: `@${user?.username}`,
          avatar: user?.image || '',
          score: earningsMap.get(id) || 0,
        };
      });
    }

    // 3. RECENT DISPUTES
    const recentDisputesData = await this.prisma.dispute.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: {
        contest: {
          include: {
            category: true,
            referee: true,
          },
        },
        host: true,
        opponent: true,
      },
    });

    const disputes = recentDisputesData.map((d) => ({
      ...d,
      category: d.contest?.category?.name || 'Unknown',
      date:
        typeof d.createdAt === 'string'
          ? d.createdAt
          : d.createdAt.toISOString().split('T')[0],
      participants: `${d.host?.firstname} ${d.host?.lastname}, ${d.opponent?.firstname} ${d.opponent?.lastname}`,
      referee: d.contest?.referee
        ? `${d.contest.referee.firstname} ${d.contest.referee.lastname}`
        : 'None',
      status: d.settled ? 'Resolved' : 'Ongoing',
    }));

    // 4. EARNINGS (Naira and SK Coins) - DYNAMIC FILTERING
    let earningsWhereNaira: any = {};
    const earningsWhereCoins: any = {};
    let earningsWhereEarnings: any = {};

    if (year) {
      const y = Number(year);
      let start = new Date(y, 0, 1);
      let end = new Date(y + 1, 0, 1);

      if (month !== undefined && month !== null && month !== -1) {
        const m = Number(month);
        start = new Date(y, m, 1);
        end = new Date(y, m + 1, 1);
      }

      if (week !== undefined && week !== null && week !== -1) {
        const w = Number(week);
        // Calculate start of the year
        const yearStart = new Date(y, 0, 1);
        // Get the first Monday of the year
        const dayOffset = (yearStart.getDay() || 7) - 1;
        const firstMonday = new Date(yearStart);
        if (dayOffset !== 0) {
          firstMonday.setDate(firstMonday.getDate() + (7 - dayOffset));
        }

        start = new Date(firstMonday);
        start.setDate(firstMonday.getDate() + (w - 1) * 7);
        end = new Date(start);
        end.setDate(start.getDate() + 7);
      }

      // Naira earnings come from multiple sources (D-18/D-19):
      // 1. Platform commission - from contest settlements (stored in Earning table)
      // 2. Referee commission - from settlement transactions with referee metadata
      // 3. Withdrawal fees - percentage from withdrawals
      // 4. Internal transfer fees - from internal wallet transfers
      // We aggregate all transaction fees (withdrawal, transfer) + platform commission from Earning table
      earningsWhereNaira = {
        OR: [
          { type: 'withdrawal', fee: { not: null } },
          { type: 'transfer', fee: { not: null } },
          { type: 'settlement', fee: { not: null } },
        ],
        ...earningsWhereNaira,
      };
      // Coin earnings filter uses createdAt (for rewardTransaction table)
      earningsWhereCoins.createdAt = { gte: start, lt: end };
      
      // Earning table filter uses 'date' field (not createdAt)
      earningsWhereEarnings = { date: { gte: start, lt: end } };
    }

    // First, get all Naira earnings from transaction fees
    const [rawEarnings, rawCoinTransactions] = await Promise.all([
      // Naira earnings = sum of fees from withdrawal, transfer, and settlement transactions
      this.prisma.transaction.findMany({
        where: earningsWhereNaira,
        select: {
          fee: true,
          type: true,
          timestamp: true,
          metadata: true,
        },
        orderBy: { timestamp: 'asc' },
      }),
      this.prisma.rewardTransaction.findMany({
        where: earningsWhereCoins,
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // Also get platform commission from Earning table (stored during contest settlement)
    // Note: Earning table uses 'date' field for date filtering, not createdAt
    const platformCommissionEarnings = await this.prisma.earning.findMany({
      where: earningsWhereEarnings,
      orderBy: { date: 'asc' },
    });

    // Grouping helper for earnings (sum fees by date)
    const groupByDate = (
      items: any[],
      dateField: string,
      amountField: string,
    ) => {
      const grouped: Record<string, number> = {};
      items.forEach((item) => {
        const dateStr = (item[dateField] as Date).toISOString().split('T')[0];
        // Convert Decimal to number to avoid string concatenation
        const value = item[amountField];
        const numericValue = typeof value === 'object' && value !== null && 'toNumber' in value
          ? value.toNumber()
          : Number(value || 0);
        grouped[dateStr] = (grouped[dateStr] || 0) + numericValue;
      });
      return Object.entries(grouped).map(([date, amount]) => ({
        date,
        amount,
      }));
    };

    // Naira earnings: use fee field from transactions (withdrawal, transfer, settlement)
    const earningsNaira = groupByDate(rawEarnings, 'timestamp', 'fee');
    // Add platform commission from Earning table
    const platformCommissionNaira = groupByDate(
      platformCommissionEarnings,
      'date',
      'amount',
    );
    // Merge platform commission into earningsNaira
    platformCommissionNaira.forEach((pc) => {
      const existing = earningsNaira.find((e) => e.date === pc.date);
      if (existing) {
        // Ensure numeric addition, not string concatenation
        existing.amount = Number(existing.amount) + Number(pc.amount);
      } else {
        earningsNaira.push(pc);
      }
    });
    // Sort by date
    earningsNaira.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Coin earnings (unchanged from original)
    const earningsCoins = groupByDate(
      rawCoinTransactions,
      'createdAt',
      'amount',
    );

    const totalNaira =
      rawEarnings.reduce((sum, item) => {
        const fee = item.fee;
        if (!fee) return sum;
        const numericFee = typeof fee === 'object' && 'toNumber' in fee
          ? (fee as any).toNumber()
          : Number(fee);
        return sum + numericFee;
      }, 0) +
      platformCommissionEarnings.reduce((sum, item) => {
        const amount = item.amount;
        if (!amount) return sum;
        const numericAmount = typeof amount === 'object' && 'toNumber' in amount
          ? (amount as any).toNumber()
          : Number(amount);
        return sum + numericAmount;
      }, 0);
    const totalCoins = rawCoinTransactions.reduce((sum, item) => {
      const amount = item.amount;
      if (!amount) return sum;
      const numericAmount = typeof amount === 'object' && 'toNumber' in amount
        ? (amount as any).toNumber()
        : Number(amount);
      return sum + numericAmount;
    }, 0);

    // Meta for available years - use earliest earnings date across all sources (Naira)
    const [firstEarningTx, firstEarningPlatform, firstCoin] = await Promise.all([
      // Find earliest transaction with fee for withdrawal/transfer/settlement
      this.prisma.transaction.findFirst({
        where: {
          OR: [
            { type: 'withdrawal', fee: { not: null } },
            { type: 'transfer', fee: { not: null } },
            { type: 'settlement', fee: { not: null } },
          ],
        },
        orderBy: { timestamp: 'asc' },
        select: { timestamp: true },
      }),
      // Find earliest platform commission from Earning table
      this.prisma.earning.findFirst({
        orderBy: { date: 'asc' },
        select: { date: true },
      }),
      this.prisma.rewardTransaction.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
    ]);
    const firstDate =
      [firstEarningTx?.timestamp, firstEarningPlatform?.date, firstCoin?.createdAt]
        .filter(Boolean)
        .sort((a: any, b: any) => a - b)[0] || new Date();
    const availableYears = Array.from(
      { length: now.getFullYear() - firstDate.getFullYear() + 1 },
      (_, i) => firstDate.getFullYear() + i,
    );

    // 5. REGIONAL USERS (Filtered by Period)
    const regionalUsersData = await this.prisma.user.groupBy({
      by: ['country'],
      where: {
        createdAt: { gte: startDate },
      },
      _count: {
        id: true,
      },
    });

    const totalRegionalUsers = regionalUsersData.reduce(
      (sum, item) => sum + item._count.id,
      0,
    );
    const regionalUsers = regionalUsersData
      .map((item) => ({
        // D-09 display-only mapping; the registration sentinel `''` normalizes to
        // null and would otherwise surface as a blank map key/label, so render it
        // as an explicit neutral bucket ("Unknown") rather than an empty string.
        country: isoToCountryName(item.country) ?? (item.country || 'Unknown'),
        count: item._count.id,
        percentage:
          totalRegionalUsers > 0
            ? (item._count.id / totalRegionalUsers) * 100
            : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      success: true,
      data: {
        stats: {
          totalPlayers,
          playersInPeriod,
          totalReferees,
          refereesInPeriod,
          totalDisputes,
          disputesInPeriod,
        },
        leaderboard,
        disputes,
        earnings: {
          naira: { total: totalNaira, daily: earningsNaira },
          coins: { total: totalCoins, daily: earningsCoins },
          availableYears,
        },
        regionalUsers,
      },
    };
  }

  async getPlayers(pagination: PaginationDto) {
    const { page = 1, perPage = 10, search, status: filterStatus } = pagination;
    const skip = (page - 1) * perPage;

    const where: any = {
      deletedAt: null,
      roles: {
        some: {
          role: {
            name: 'user',
          },
        },
      },
    };

    if (search) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { username: { contains: search, mode: 'insensitive' } },
            { firstname: { contains: search, mode: 'insensitive' } },
            { lastname: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    if (filterStatus === 'blocked') {
      where.status = 'blocked';
    } else if (filterStatus === 'dispute') {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { hostedDisputes: { some: { settled: false } } },
            { opponentDisputes: { some: { settled: false } } },
          ],
        },
      ];
    }

    const [players, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: perPage,
        include: {
          _count: {
            select: {
              // "Total games" on the admin player table must match the profile
              // `No. of Contest` contract: only started/settled contests.
              contestParticipations: {
                where: countableContestParticipationWhere(),
              },
              hostedDisputes: { where: { settled: false } }, // Unsettled disputes
              opponentDisputes: { where: { settled: false } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    // Calculate earnings from winning contests
    const playerIds = players.map((p) => p.id);
    const earnings = await this.prisma.transaction.groupBy({
      by: ['receiverId'],
      where: {
        receiverId: { in: playerIds },
        type: 'settlement',
        metadata: {
          path: ['action'],
          equals: 'WON_CONTEST',
        },
      },
      _sum: {
        amount: true,
      },
    });

    const earningsMap = new Map(
      earnings.map((e) => [e.receiverId, e._sum.amount || 0]),
    );

    const transformedPlayers = players.map((p) => {
      const unsettledDisputes =
        (p._count?.hostedDisputes || 0) + (p._count?.opponentDisputes || 0);
      const totalWinningEarnings = earningsMap.get(p.id) || 0;

      let status: 'active' | 'blocked' | 'with_dispute' = 'active';
      if (p.status?.toLowerCase() === 'blocked') {
        status = 'blocked';
      } else if (unsettledDisputes > 0) {
        status = 'with_dispute';
      }

      return {
        id: p.id,
        name: `${p.firstname} ${p.lastname}`,
        username: p.username || '',
        totalGames: p._count?.contestParticipations || 0,
        totalDispute: unsettledDisputes,
        dateJoined:
          p.createdAt.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          }) +
          ' | ' +
          p.createdAt.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          }),
        country: isoToCountryName(p.country) ?? p.country,
        avatar: p.image,
        totalEarnings: `₦${totalWinningEarnings.toLocaleString()}`,
        winnings: p.wins,
        losses: p.losses,
        status,
        statusReason: p.statusReason,
      };
    });

    return {
      data: transformedPlayers,
      meta: {
        currentPage: page,
        totalPages: Math.ceil(total / perPage),
        totalItems: total,
        hasNextPage: page * perPage < total,
        hasPrevPage: page > 1,
      },
    };
  }

  async getPlayerById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            // Player-details "Total games" — same counted-states contract as
            // the players list and the mobile/web profile.
            contestParticipations: {
              where: countableContestParticipationWhere(),
            },
            hostedDisputes: { where: { settled: false } },
            opponentDisputes: { where: { settled: false } },
          },
        },
        sentTransactions: {
          take: 5,
          orderBy: { timestamp: 'desc' },
          include: { sender: true, receiver: true },
        },
        receivedTransactions: {
          take: 5,
          orderBy: { timestamp: 'desc' },
          include: { sender: true, receiver: true },
        },
      },
    });

    if (!user || user.deletedAt)
      throw new NotFoundException('Player not found');

    // Calculate earnings for this player
    const earnings = await this.prisma.transaction.aggregate({
      where: {
        receiverId: user.id,
        type: 'settlement',
        metadata: {
          path: ['action'],
          equals: 'WON_CONTEST',
        },
      },
      _sum: {
        amount: true,
      },
    });

    const unsettledDisputes =
      (user._count?.hostedDisputes || 0) + (user._count?.opponentDisputes || 0);
    const totalWinningEarnings = earnings._sum.amount || 0;

    const allTransactions = [
      ...(user.sentTransactions || []),
      ...(user.receivedTransactions || []),
    ];

    // Deduplicate transactions by ID in case user is both sender and receiver
    const transactionMap = new Map();
    allTransactions.forEach((t) => transactionMap.set(t.id, t));

    const mergedTransactions = Array.from(transactionMap.values())
      .sort(
        (a: any, b: any) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )
      .slice(0, 5);

    let status: 'active' | 'blocked' | 'with_dispute' = 'active';
    if (user.status?.toLowerCase() === 'blocked') {
      status = 'blocked';
    } else if (unsettledDisputes > 0) {
      status = 'with_dispute';
    }

    return {
      id: user.id,
      name: `${user.firstname} ${user.lastname}`,
      username: user.username || '',
      totalGames: user._count?.contestParticipations || 0,
      totalDispute: unsettledDisputes,
      dateJoined:
        user.createdAt.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }) +
        ' | ' +
        user.createdAt.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        }),
      // WR-06: never fall back to a hardcoded `'Nigeria'`. The registration
      // sentinel `''` is an unresolvable region the guard DENIES; displaying
      // `'Nigeria'` for it misinforms the admin operating the region gate.
      // Mirror `getPlayers` (:384): keep the raw value, blank -> null.
      country: isoToCountryName(user.country) ?? (user.country || null),
      avatar: user.image,
      totalEarnings: `₦${totalWinningEarnings.toLocaleString()}`,
      winnings: user.wins,
      losses: user.losses,
      status,
      statusReason: user.statusReason,
      transactions: mergedTransactions.map((t: any) => ({
        id: t.id,
        amount: t.amount,
        type: t.type,
        status: t.status,
        timestamp: t.timestamp,
        metadata: t.metadata,
        senderId: t.senderId,
        receiverId: t.receiverId,
        sender: t.sender
          ? {
              id: t.sender.id,
              username: t.sender.username,
              firstname: t.sender.firstname,
              lastname: t.sender.lastname,
            }
          : null,
        receiver: t.receiver
          ? {
              id: t.receiver.id,
              username: t.receiver.username,
              firstname: t.receiver.firstname,
              lastname: t.receiver.lastname,
            }
          : null,
      })),
    };
  }

  async getPlayerStats() {
    const now = new Date();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    if (day !== 1) {
      startOfWeek.setDate(startOfWeek.getDate() - (day - 1));
    }

    const [
      totalPlayers,
      playersThisWeek,
      activePlayersCount,
      blockedPlayers,
      disputedPlayers,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          deletedAt: null,
          roles: { some: { role: { name: 'user' } } },
        },
      }),
      this.prisma.user.count({
        where: {
          deletedAt: null,
          roles: { some: { role: { name: 'user' } } },
          createdAt: { gte: startOfWeek },
        },
      }),
      this.prisma.user.count({
        where: {
          deletedAt: null,
          roles: { some: { role: { name: 'user' } } },
          contestParticipations: { some: {} },
        },
      }),
      this.prisma.user.count({
        where: {
          deletedAt: null,
          roles: { some: { role: { name: 'user' } } },
          status: 'blocked',
        },
      }),
      this.prisma.user.count({
        where: {
          roles: { some: { role: { name: 'user' } } },
          OR: [
            { hostedDisputes: { some: { settled: false } } },
            { opponentDisputes: { some: { settled: false } } },
          ],
        },
      }),
    ]);

    // For "Active Players this week", we'd check participations in this week's contests
    const activeThisWeek = await this.prisma.user.count({
      where: {
        roles: { some: { role: { name: 'user' } } },
        contestParticipations: {
          some: {
            contest: {
              createdAt: { gte: startOfWeek },
            },
          },
        },
      },
    });

    return {
      totalPlayers,
      playersThisWeek,
      activePlayersCount,
      activeThisWeek,
      blockedPlayers,
      disputedPlayers,
    };
  }

  async getAdmins(pagination: PaginationDto) {
    const { page, perPage: limit, search } = pagination;
    const skip = (page - 1) * limit;

    const whereUser = {
      deletedAt: null,
      roles: {
        some: {
          role: {
            name: { not: 'user' },
          },
        },
      },
      ...(search && {
        OR: [
          { firstname: { contains: search, mode: 'insensitive' as any } },
          { lastname: { contains: search, mode: 'insensitive' as any } },
          { email: { contains: search, mode: 'insensitive' as any } },
        ],
      }),
    };

    const whereInvite = {
      status: 'pending' as any,
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' as any } },
          { lastName: { contains: search, mode: 'insensitive' as any } },
          { email: { contains: search, mode: 'insensitive' as any } },
        ],
      }),
    };

    // For a unified list, we fetch invites and users.
    // If we have search, we filter both.
    const [totalUsers, totalInvites] = await Promise.all([
      this.prisma.user.count({ where: whereUser }),
      this.prisma.adminInvite.count({ where: whereInvite }),
    ]);

    const invitesToTake = Math.min(limit, Math.max(0, totalInvites - skip));
    const invitesToSkip = Math.min(totalInvites, skip);

    const usersToSkip = Math.max(0, skip - totalInvites);
    const usersToTake = limit - invitesToTake;

    const [invites, users] = await Promise.all([
      invitesToTake > 0
        ? this.prisma.adminInvite.findMany({
            where: whereInvite,
            skip: invitesToSkip,
            take: invitesToTake,
            include: { role: true },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      usersToTake > 0
        ? this.prisma.user.findMany({
            where: whereUser,
            skip: usersToSkip,
            take: usersToTake,
            include: {
              roles: {
                include: { role: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
    ]);

    // Fetch live presence status for all active users
    const allUserIds = users.map((u) => u.id);
    const onlineStatusObj = await this.presence.getOnlineStatus(allUserIds);

    const combinedData = [
      ...invites.map((i) => ({
        id: i.id,
        name: `${i.firstName} ${i.lastName}`,
        email: i.email,
        image: null,
        role: i.role.name,
        status: 'Pending',
        isOnline: false, // Invites cannot be online
        lastActive: null,
        createdAt: i.createdAt,
      })),
      ...users.map((u) => {
        const isOnline = onlineStatusObj[u.id] || false;
        return {
          id: u.id,
          name: `${u.firstname} ${u.lastname}`,
          email: u.email,
          image: u.image,
          role: u.roles[0]?.role?.name || 'admin',
          status: u.status === 'blocked' || u.deletedAt ? 'Inactive' : 'Active',
          isOnline,
          lastActive: isOnline
            ? null
            : (u.lastActiveAt || u.lastLoginAt)?.toISOString() || null,
          createdAt: u.createdAt,
        };
      }),
    ].slice(0, limit);

    const total = totalUsers + totalInvites;
    const lastPage = Math.ceil(total / limit);

    return {
      data: combinedData,
      meta: {
        total,
        perPage: limit,
        currentPage: page,
        lastPage,
        from: total > 0 ? (page - 1) * limit + 1 : null,
        to: Math.min(page * limit, total),
      },
      links: {
        first: 1,
        last: lastPage,
        prev: page > 1 ? page - 1 : null,
        next: page < lastPage ? page + 1 : null,
      },
    };
  }

  async getRolesPermissionsSummary() {
    const [adminCount, inviteCount, roleCount, permissionCount] =
      await Promise.all([
        this.prisma.user.count({
          where: { roles: { some: { role: { name: { not: 'user' } } } } },
        }),
        this.prisma.adminInvite.count({ where: { status: 'pending' as any } }),
        this.prisma.role.count({
          where: { name: { not: 'user' } },
        }),
        this.prisma.permission.count(),
      ]);

    return {
      admins: adminCount + inviteCount,
      roles: roleCount,
      permissions: permissionCount,
    };
  }

  async updatePlayerStatus(userId: string, status: string, reason?: string) {
    const updatedStatus = status.toLowerCase();

    // If blocking, revoke all sessions
    if (updatedStatus === 'blocked') {
      await this.prisma.userSession.deleteMany({
        where: { userId },
      });
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        status: updatedStatus,
        statusReason: reason || null,
      },
    });
  }

  async suspendAdmin(
    targetId: string,
    status: string,
    reason: string | undefined,
    adminId: string,
  ) {
    if (targetId === adminId) {
      throw new ForbiddenException('You cannot suspend your own account');
    }

    const [targetUser, adminUser] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetId },
        include: { roles: { include: { role: true } } },
      }),
      this.prisma.user.findUnique({
        where: { id: adminId },
        include: { roles: { include: { role: true } } },
      }),
    ]);

    if (!targetUser) throw new NotFoundException('Admin user not found');
    if (!adminUser) throw new NotFoundException('Current admin not found');

    const targetRole = targetUser.roles[0]?.role?.name;
    const adminRole = adminUser.roles[0]?.role?.name;

    // Admin cannot suspend Super Admin
    if (targetRole === 'super admin' && adminRole === 'admin') {
      throw new ForbiddenException(
        'You do not have permission to suspend a Super Admin',
      );
    }

    const updatedStatus =
      status.toLowerCase() === 'inactive' ? 'blocked' : 'active';

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Update status
        const user = await tx.user.update({
          where: { id: targetId },
          data: {
            status: updatedStatus === 'blocked' ? 'blocked' : null,
            statusReason: reason || null,
          },
        });

        // 2. If blocking, revoke all sessions
        if (updatedStatus === 'blocked') {
          await tx.userSession.deleteMany({
            where: { userId: targetId },
          });
        }

        // 3. Log action
        await tx.auditLog.create({
          data: {
            userId: adminId,
            entityType: 'User',
            entityId: targetId,
            action:
              updatedStatus === 'blocked'
                ? 'SUSPEND_ADMIN'
                : 'REACTIVATE_ADMIN',
            metadata: {
              reason: reason || 'No reason provided',
              previousStatus: targetUser.status,
              targetEmail: targetUser.email,
            },
          },
        });

        return {
          success: true,
          message: `Admin ${updatedStatus === 'blocked' ? 'suspended' : 'reactivated'} successfully`,
          user,
        };
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }

  async removeAdmin(targetId: string, adminId: string) {
    // 1. Check if target is an invite
    const invite = await this.prisma.adminInvite.findUnique({
      where: { id: targetId },
    });
    if (invite) {
      await this.prisma.adminInvite.delete({ where: { id: targetId } });
      return { success: true, message: 'Admin invite removed successfully' };
    }

    // 2. Target is a user
    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { roles: { include: { role: true } } },
    });

    if (!targetUser) throw new NotFoundException('Admin not found');

    // 3. Security Checks
    if (targetId === adminId) {
      throw new ForbiddenException('You cannot remove yourself');
    }

    const caller = await this.prisma.user.findUnique({
      where: { id: adminId },
      include: { roles: { include: { role: true } } },
    });

    const targetRoles = targetUser.roles.map((r) => r.role.name.toLowerCase());
    const callerRoles =
      caller?.roles.map((r) => r.role.name.toLowerCase()) || [];

    const isTargetSuperAdmin = targetRoles.includes('super admin');
    const isCallerSuperAdmin = callerRoles.includes('super admin');

    // Prevent non-superadmins from removing superadmins
    if (isTargetSuperAdmin && !isCallerSuperAdmin) {
      throw new ForbiddenException(
        'Only a Super Admin can remove another Super Admin',
      );
    }

    // Prevent removing the last super admin
    if (isTargetSuperAdmin) {
      const superAdminCount = await this.prisma.user.count({
        where: {
          roles: { some: { role: { name: 'super admin' } } },
          deletedAt: null,
        },
      });
      if (superAdminCount <= 1) {
        throw new ForbiddenException(
          'At least one Super Admin must remain in the system',
        );
      }
    }

    // 4. Perform Removal in Transaction
    await this.prisma.$transaction(
      async (tx) => {
        const timestamp = Date.now();
        const newEmail = `deleted_${timestamp}_${targetUser.email}`;
        const newPhone = `deleted_${timestamp}_${targetUser.phone}`;

        // Soft delete user and clear status
        await tx.user.update({
          where: { id: targetId },
          data: {
            deletedAt: new Date(),
            email: newEmail,
            phone: newPhone,
            status: null,
          },
        });

        // Remove all admin roles and permissions
        await tx.userRole.deleteMany({ where: { userId: targetId } });
        await tx.userPermission.deleteMany({ where: { userId: targetId } });

        // Kill all active sessions
        await tx.userSession.deleteMany({ where: { userId: targetId } });

        // Audit Log
        await tx.auditLog.create({
          data: {
            userId: adminId,
            entityType: 'User',
            entityId: targetId,
            action: 'REMOVE_ADMIN',
            metadata: {
              targetEmail: targetUser.email,
            },
          },
        });
      },
      { maxWait: 5000, timeout: 15000 },
    );

    return { success: true, message: 'Admin removed successfully' };
  }

  async getAdminById(id: string) {
    // Check if it's an invite
    const invite = await this.prisma.adminInvite.findUnique({ where: { id } });
    if (invite) {
      return {
        id: invite.id,
        firstName: invite.firstName,
        lastName: invite.lastName,
        email: invite.email,
        roleName: invite.roleName,
        permissionNames: invite.permissionNames,
        status: 'Pending',
      };
    }

    // Check if it's a user
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: true } },
        permissions: { include: { permission: true } },
      },
    });

    if (!user || user.deletedAt) throw new NotFoundException('Admin not found');

    return {
      id: user.id,
      firstName: user.firstname,
      lastName: user.lastname,
      email: user.email,
      roleName: user.roles[0]?.role?.name || 'admin',
      permissionNames: user.permissions.map((p: any) => p.permission.name),
      status: user.status === 'blocked' ? 'Inactive' : 'Active',
    };
  }

  async updateAdmin(
    id: string,
    data: {
      roleName: string;
      permissionNames: string[];
      firstName?: string;
      lastName?: string;
      password?: string;
    },
  ) {
    // Check if invite
    const invite = await this.prisma.adminInvite.findUnique({ where: { id } });
    if (invite) {
      const updateData: any = {
        roleName: data.roleName,
        permissionNames: data.permissionNames,
      };
      if (data.firstName) updateData.firstName = data.firstName;
      if (data.lastName) updateData.lastName = data.lastName;

      await this.prisma.adminInvite.update({
        where: { id },
        data: updateData,
      });
      return { success: true, message: 'Admin invite updated successfully' };
    }

    // Check if user (roles + direct permissions are needed to tell whether this
    // edit actually changes authorization — M-01).
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: true } },
        permissions: { include: { permission: true } },
      },
    });
    if (!user) throw new NotFoundException('Admin not found');

    let hashedPassword = undefined;
    if (data.password) {
      hashedPassword = await argon.hash(data.password);
    }

    // M-01 — align this provisioning path with the ME-03 invalidation contract
    // used by RolesService: a role/permission change must invalidate the user's
    // live sessions so the refresh path re-derives the new claim set from the
    // DB. A name/password-only edit must NOT log the user out, so detect the
    // authorization change up-front.
    const targetRoleName = data.roleName.toLowerCase();
    const targetIsDefaultAdminRole = ['admin', 'super admin'].includes(
      targetRoleName,
    );
    const targetPermissionNames = new Set(
      (data.permissionNames ?? []).map((name) => name.toLowerCase()),
    );
    if (targetIsDefaultAdminRole) {
      targetPermissionNames.add(DEFAULT_ADMIN_PERMISSION);
    }

    const currentRoleName = user.roles[0]?.role?.name?.toLowerCase() ?? null;
    const currentPermissionNames = new Set(
      user.permissions.map((p: any) => p.permission.name.toLowerCase()),
    );
    const authorizationChanged =
      currentRoleName !== targetRoleName ||
      currentPermissionNames.size !== targetPermissionNames.size ||
      [...targetPermissionNames].some(
        (name) => !currentPermissionNames.has(name),
      );

    await this.prisma.$transaction(
      async (tx) => {
        // Update names and password
        if (data.firstName || data.lastName || hashedPassword) {
          await tx.user.update({
            where: { id },
            data: {
              ...(data.firstName && { firstname: data.firstName }),
              ...(data.lastName && { lastname: data.lastName }),
              ...(hashedPassword && { password: hashedPassword }),
            },
          });
        }

        // Update Role
        const role = await tx.role.findUnique({
          where: { name: data.roleName.toLowerCase() },
        });
        if (!role)
          throw new NotFoundException(`Role ${data.roleName} not found`);

        // Delete existing roles and assign new
        await tx.userRole.deleteMany({ where: { userId: user.id } });
        await tx.userRole.create({
          data: { userId: user.id, roleId: role.id },
        });

        // Update Permissions. For admin/super-admin roles the effective set is the
        // UNION of the submitted names and the canonical default, so the
        // destructive delete-all-then-recreate can never strip `view dashboard`.
        // Every other role keeps the exact previous behavior (no union, no
        // default) — see ensureDefaultAdminPermission's role gate.
        await tx.userPermission.deleteMany({ where: { userId: user.id } });

        const isDefaultAdminRole = ['admin', 'super admin'].includes(
          role.name.toLowerCase(),
        );
        const effectivePermissionNames = isDefaultAdminRole
          ? [
              ...new Set([
                ...(data.permissionNames ?? []),
                DEFAULT_ADMIN_PERMISSION,
              ]),
            ]
          : data.permissionNames;

        if (effectivePermissionNames && effectivePermissionNames.length > 0) {
          const permissions = await tx.permission.findMany({
            where: { name: { in: effectivePermissionNames } },
          });
          await tx.userPermission.createMany({
            data: permissions.map((p: any) => ({
              userId: user.id,
              permissionId: p.id,
            })),
          });
        }

        // Create-or-fail-closed for a missing permission row; no-op for non-admin.
        await ensureDefaultAdminPermission(tx, user.id, role.name);

        // M-01: mirror RolesService — drop live sessions when the effective
        // authorization changed, so a stale claim set cannot outlive the edit.
        if (authorizationChanged) {
          await tx.userSession.deleteMany({ where: { userId: user.id } });
        }
      },
      { maxWait: 5000, timeout: 15000 },
    );

    // Notify user to refetch their permissions
    this.eventsGateway.emitToUser(id, 'permissions:changed', {
      action: 'updated',
      role: data.roleName,
    });

    return { success: true, message: 'Admin updated successfully' };
  }
}
