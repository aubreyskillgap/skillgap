import { Controller, Get, Post, Body, Param, Patch, UseInterceptors, UploadedFiles, Request, Query } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { tmpdir } from 'os';
import { PermissionsGuard } from '../permissions/guards/permissions.guard';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import { DisputesService } from './disputes.service';
import { CreateDisputeDto, ResolveDisputeDto } from './dto';
import { PaginationDto } from '../../common/dto/pagination.dto';

const upload = diskStorage({
  destination: tmpdir(),
});

@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Post()
  create(@Body() dto: CreateDisputeDto) {
    return this.disputesService.create(dto);
  }

  @Get()
  @Permissions('manage disputes')
  findAll(@Query() pagination: PaginationDto) {
    return this.disputesService.findAll(pagination);
  }

  @Get('stats')
  @Permissions('manage disputes')
  getStats() {
    return this.disputesService.getStats();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.disputesService.findOne(id);
  }

  @Post(':id/messages')
  @UseInterceptors(FilesInterceptor('evidence', 5, { 
    storage: upload,
    limits: { fileSize: 200 * 1024 * 1024 } 
  }))
  sendMessage(
    @Param('id') id: string,
    @Request() req,
    @Body() body: { message: string },
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.disputesService.createMessage(id, req.user.sub, body.message, files);
  }

  @Patch(':id/settle')
  @Permissions('manage disputes')
  settle(@Param('id') id: string) {
    return this.disputesService.settle(id);
  }

  @Post(':id/resolve')
  @Permissions('manage disputes')
  resolve(@Param('id') id: string, @Body() dto: ResolveDisputeDto) {
    return this.disputesService.resolveDispute(id, dto.winnerId, dto.winnerTeamId);
  }
}
