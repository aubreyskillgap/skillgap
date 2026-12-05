import { Controller, Post, Get, Body, Param, UseGuards, Request, Query, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards';
import { ContestChatService } from '../services/contest-chat.service';
import { CreateChatMessageDto } from '../dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

const upload = memoryStorage();

@Controller('contests')
@UseGuards(JwtAuthGuard)
export class ContestChatController {
  constructor(private readonly chatService: ContestChatService) {}

  @Get(':id/chat')
  async getChatHistory(
    @Param('id') id: string,
    @Request() req,
    @Query() query: { page?: string; limit?: string },
  ) {
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    return this.chatService.getChatHistory(id, req.user.sub, { page, limit });
  }

  @Post(':id/chat')
  @UseInterceptors(FilesInterceptor('attachments', 5, { storage: upload }))
  async sendMessage(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: CreateChatMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.chatService.sendMessage(id, req.user.sub, dto, files);
  }
}
