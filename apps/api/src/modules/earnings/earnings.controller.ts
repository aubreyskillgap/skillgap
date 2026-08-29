import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { EarningsService } from './earnings.service';
import { CreateEarningDto } from './dto';
import { JwtAuthGuard } from '../auth/guards';

@Controller('earnings')
@UseGuards(JwtAuthGuard)
export class EarningsController {
  constructor(private readonly earningsService: EarningsService) {}

  @Post()
  create(@Body() dto: CreateEarningDto) {
    return this.earningsService.create(dto);
  }

  @Get()
  findAll() {
    return this.earningsService.findAll();
  }

  @Get('total')
  getTotalEarnings() {
    return this.earningsService.getTotalEarnings();
  }
}
