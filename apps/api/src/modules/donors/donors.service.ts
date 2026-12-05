import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDonorDto } from './dto';

@Injectable()
export class DonorsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateDonorDto) {
    return this.prisma.donor.create({
      data: {
        ...dto,
      },
    });
  }

  async findAll() {
    return this.prisma.donor.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }
}
