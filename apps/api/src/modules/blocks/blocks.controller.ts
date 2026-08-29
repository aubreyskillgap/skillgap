import {
  Controller,
  Post,
  Delete,
  Get,
  Param,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { BlocksService } from './blocks.service';
import { JwtAuthGuard } from '../auth/guards';
import { PaginationDto } from '../../common/dto/pagination.dto';

@UseGuards(JwtAuthGuard)
@Controller('blocks')
export class BlocksController {
  constructor(private readonly blocksService: BlocksService) {}

  @Post(':userId')
  async blockUser(@Req() req: any, @Param('userId') userId: string) {
    return this.blocksService.blockUser(req.user.sub, userId);
  }

  @Delete(':userId')
  async unblockUser(@Req() req: any, @Param('userId') userId: string) {
    return this.blocksService.unblockUser(req.user.sub, userId);
  }

  @Get()
  async getBlockedUsers(@Req() req: any, @Query() pagination: PaginationDto) {
    return this.blocksService.getBlockedUsers(req.user.sub, pagination);
  }
}
