import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiTags,
} from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards';
import { ResponseMessage } from 'src/common/decorators/response-message.decorator';
import { ChatService } from './services/chat.service';
import { CreateConversationDto, HistoryQueryDto, SendMessageDto } from './dto';

type AuthedRequest = { user: { sub: string } };

/** 10MB per file, max 5 files — media is uploaded from a phone camera roll. */
const CHAT_UPLOAD = {
  storage: memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
};

/**
 * Private 1:1 chat REST surface (CHAT-03/04/05).
 *
 * Thin handlers return RAW data (the global `TransformInterceptor` wraps the
 * envelope); the caller is always `req.user.sub`. Mutating routes are
 * `@Throttle`-gated (D-26 / T-04-15).
 *
 * Route order: the static `conversations/by-user/:userId` is declared before
 * `conversations/:id/...` so Nest matches the peer lookup first.
 */
@ApiTags('chat')
@ApiBearerAuth()
@Controller({ path: 'chat', version: '1' })
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('conversations')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async createConversation(
    @Request() req: AuthedRequest,
    @Body() dto: CreateConversationDto,
  ) {
    return this.chatService.findOrCreateConversation(req.user.sub, dto.userId);
  }

  @Get('conversations')
  async listConversations(
    @Request() req: AuthedRequest,
    @Query() query: HistoryQueryDto,
  ) {
    return this.chatService.listConversations(req.user.sub, query);
  }

  @Get('conversations/by-user/:userId')
  async getConversationByUser(
    @Request() req: AuthedRequest,
    @Param('userId') userId: string,
  ) {
    return this.chatService.findConversationByPeer(req.user.sub, userId);
  }

  @Get('conversations/:id/messages')
  async getHistory(
    @Request() req: AuthedRequest,
    @Param('id') id: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.chatService.getHistory(id, req.user.sub, query);
  }

  @Post('conversations/:id/messages')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseInterceptors(FilesInterceptor('attachments', 5, CHAT_UPLOAD))
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        body: { type: 'string', maxLength: 2000 },
        clientId: { type: 'string', maxLength: 64 },
        attachments: {
          type: 'array',
          maxItems: 5,
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ResponseMessage('Sent')
  async sendMessage(
    @Request() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return this.chatService.sendMessage(id, req.user.sub, dto, files);
  }

  @Patch('conversations/:id/read')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ResponseMessage('Read')
  async markRead(
    @Request() req: AuthedRequest,
    @Param('id') id: string,
    @Body() body: { lastReadMessageId?: string },
  ) {
    return this.chatService.markRead(id, req.user.sub, body?.lastReadMessageId);
  }

  @Delete('conversations/:id')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ResponseMessage('Hidden')
  async hideConversation(
    @Request() req: AuthedRequest,
    @Param('id') id: string,
  ) {
    return this.chatService.hideConversation(id, req.user.sub);
  }
}
