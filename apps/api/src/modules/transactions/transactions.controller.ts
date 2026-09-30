import { Controller, Get, Param, UseGuards, Query, Request, NotFoundException } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { JwtAuthGuard } from '../auth/guards';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { Permissions } from '../permissions/decorators/permissions.decorator';

/**
 * CR-05: the permission that gates reads of OTHER people's ledger rows.
 *
 * The review suggested `manage transactions`, but that string is not in the
 * seeded permission catalogue (`prisma/seed.ts` seeds manage users / contests /
 * payments / roles / permissions / disputes / rewards / categories). Because
 * PermissionsGuard denies by default and only exempts `super admin`, using an
 * unseeded string would 403 this route for every role until the database was
 * reseeded. `manage payments` is the existing seeded permission closest in
 * meaning and is already granted to the roles that legitimately need it.
 */
const MANAGE_TRANSACTIONS = 'manage payments';

@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @Permissions(MANAGE_TRANSACTIONS)
  async getAllTransactions(@Query() pagination: PaginationDto) {
    return this.transactionsService.getAllTransactions(pagination);
  }

  @Get('me')
  async getMyTransactions(@Request() req: any, @Query() pagination: PaginationDto) {
    return this.transactionsService.getMyTransactions(req.user.sub, pagination);
  }

  @Get('me/stats')
  async getMyTransactionStats(
    @Request() req: any,
    @Query('month') month?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.transactionsService.getMyTransactionStats(req.user.sub, month, startDate, endDate);
  }

  @Get('info')
  async getTransactionInfo() {
    return this.transactionsService.getTransactionInfo();
  }

  /**
   * CR-05: declared BEFORE `:userId`. These are two-segment paths today so
   * Express would not match `:userId` for them, but relying on that is fragile
   * — the moment either route changes shape, `id` silently resolves as a user
   * id. Declaring the literal-prefixed route first makes the ordering
   * explicit rather than incidental.
   *
   * The ownership check is delegated to the service, which folds it into the
   * query: a foreign id returns 404, not 403, so ids cannot be enumerated.
   */
  @Get('id/:id')
  async getTransactionById(@Request() req: any, @Param('id') id: string) {
    return this.transactionsService.getTransactionById(id, {
      requesterId: req.user.sub,
      canManage: this.canManageTransactions(req),
    });
  }

  @Get(':userId')
  async getUserTransactions(@Request() req: any, @Param('userId') userId: string) {
    // Owner-or-manage. A foreign userId answers 404 rather than 403 so the
    // route does not confirm that some other account exists.
    if (userId !== req.user.sub && !this.canManageTransactions(req)) {
      throw new NotFoundException('Not found');
    }
    return this.transactionsService.getUserTransactions(userId);
  }

  /**
   * Mirrors PermissionsGuard's own check (including its `super admin` bypass)
   * for the two routes that need an owner-or-manage decision rather than a
   * blanket guard.
   */
  private canManageTransactions(req: any): boolean {
    return (
      req.user?.permissions?.includes(MANAGE_TRANSACTIONS) === true ||
      req.user?.roles?.includes('super admin') === true
    );
  }
}
