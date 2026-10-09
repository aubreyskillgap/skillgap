import {
  Body,
  Controller,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards';
import { ResponseMessage } from 'src/common/decorators/response-message.decorator';
import { ChatService } from './services/chat.service';
import { CreateConversationDto, SendMessageDto } from './dto';

type AuthedRequest = { user: { sub: string } };

/**
 * Private 1:1 chat REST surface (CHAT-03/04/05).
 *
 * Thin handlers return RAW data (the global `TransformInterceptor` wraps the
 * envelope); the caller is always `req.user.sub`. Mutating routes are
 * `@Throttle`-gated (D-26 / T-04-15).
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

  @Post('conversations/:id/messages')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ResponseMessage('Sent')
  async sendMessage(
    @Request() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chatService.sendMessage(id, req.user.sub, dto);
  }
}
