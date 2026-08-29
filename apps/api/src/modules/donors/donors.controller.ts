import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { DonorsService } from './donors.service';
import { CreateDonorDto } from './dto';
import { JwtAuthGuard } from '../auth/guards';

@Controller('donors')
@UseGuards(JwtAuthGuard)
export class DonorsController {
  constructor(private readonly donorsService: DonorsService) {}

  @Post()
  create(@Body() dto: CreateDonorDto) {
    return this.donorsService.create(dto);
  }

  @Get()
  findAll() {
    return this.donorsService.findAll();
  }
}
