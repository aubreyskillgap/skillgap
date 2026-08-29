import { Controller, Get, Param, UseGuards, Query, Request } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { JwtAuthGuard } from '../auth/guards';
import { PaginationDto } from 'src/common/dto/pagination.dto';

@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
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

  @Get(':userId')
  async getUserTransactions(@Param('userId') userId: string) {
    return this.transactionsService.getUserTransactions(userId);
  }

  @Get('id/:id')
  async getTransactionById(@Param('id') id: string) {
    return this.transactionsService.getTransactionById(id);
  }
}
