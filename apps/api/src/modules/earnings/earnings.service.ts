import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateEarningDto } from './dto';

@Injectable()
export class EarningsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateEarningDto) {
    return this.prisma.earning.create({
      data: {
        ...dto,
      },
    });
  }

  async findAll() {
    return this.prisma.earning.findMany({
      orderBy: { day: 'desc' },
    });
  }

  async getTotalEarnings() {
    const earnings = await this.prisma.earning.groupBy({
      by: ['day'],
      _sum: {
        amount: true,
      },
    });

    // Convert to dictionary format { "Monday": 123.45, ... }
    const result = {};
    earnings.forEach((item) => {
      result[item.day] = item._sum.amount;
    });

    return result;
  }
}
