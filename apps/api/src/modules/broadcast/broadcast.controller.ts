import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ResponseMessage } from 'src/common/decorators/response-message.decorator';
import { JwtAuthGuard } from '../auth/guards';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import {
  AudienceQueryDto,
  RecipientCountQueryDto,
} from './dto/audience-query.dto';
import { BroadcastQueryDto } from './dto/broadcast-query.dto';
import { CreateBroadcastDto } from './dto/create-broadcast.dto';
import { RescheduleBroadcastDto } from './dto/reschedule-broadcast.dto';
import { BroadcastService } from './services/broadcast.service';

type AuthedRequest = { user: { sub: string } };

/**
 * Broadcast admin surface (NOTF-01/NOTF-02). Thin handlers return RAW data — the
 * global `TransformInterceptor` owns the envelope. Every route is permission-gated
 * by `manage notifications` (D-21 / T-05-01 / T-05-10 / T-05-15).
 *
 * Route order: EVERY static single-segment GET (`recipients/count`, `audience`)
 * is declared before the dynamic `@Get(':id')` / `@Get(':id/recipients')` so it is
 * not shadowed by `:id` (Nest matches in declaration order).
 */
@ApiTags('broadcast')
@ApiBearerAuth()
@Controller({ path: 'broadcast', version: '1' })
@UseGuards(JwtAuthGuard)
export class BroadcastController {
  constructor(private readonly broadcastService: BroadcastService) {}

  @Get('recipients/count')
  @Permissions('manage notifications')
  @ApiOperation({ summary: 'Preview the distinct eligible recipient count' })
  @ApiResponse({ status: 200, description: 'Distinct eligible user count' })
  async countRecipients(@Query() query: RecipientCountQueryDto) {
    const count = await this.broadcastService.countRecipients(
      query.segment,
      query.userIds ?? [],
    );
    return { count };
  }

  @Get('audience')
  @Permissions('manage notifications')
  @ApiOperation({ summary: 'Paginated, searchable audience picker' })
  @ApiResponse({ status: 200, description: 'Paginated user list' })
  listAudience(@Query() query: AudienceQueryDto) {
    return this.broadcastService.listAudience(query);
  }

  @Get()
  @Permissions('manage notifications')
  @ApiOperation({ summary: 'Paginated broadcast history' })
  @ApiResponse({ status: 200, description: 'Paginated broadcast list' })
  findAll(@Query() query: BroadcastQueryDto) {
    return this.broadcastService.findAll(query);
  }

  @Get(':id')
  @Permissions('manage notifications')
  @ApiOperation({ summary: 'Broadcast detail' })
  @ApiResponse({ status: 404, description: 'Broadcast not found' })
  findOne(@Param('id') id: string) {
    return this.broadcastService.findOne(id);
  }

  @Get(':id/recipients')
  @Permissions('manage notifications')
  @ApiOperation({ summary: 'Per-recipient delivery drill-down' })
  @ApiResponse({ status: 404, description: 'Broadcast not found' })
  findRecipients(@Param('id') id: string, @Query() query: BroadcastQueryDto) {
    return this.broadcastService.findRecipients(id, query);
  }

  @Post()
  @Permissions('manage notifications')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ResponseMessage('Broadcast queued')
  @ApiOperation({ summary: 'Compose and send/schedule a broadcast' })
  @ApiResponse({ status: 201, description: 'Broadcast persisted and queued' })
  @ApiResponse({ status: 400, description: 'No eligible recipients' })
  create(@Request() req: AuthedRequest, @Body() dto: CreateBroadcastDto) {
    return this.broadcastService.create(req.user.sub, dto);
  }

  @Post(':id/cancel')
  @Permissions('manage notifications')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ResponseMessage('Broadcast cancelled')
  @ApiOperation({ summary: 'Cancel a scheduled broadcast' })
  cancel(@Param('id') id: string) {
    return this.broadcastService.cancel(id);
  }

  @Patch(':id/reschedule')
  @Permissions('manage notifications')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ResponseMessage('Broadcast rescheduled')
  @ApiOperation({ summary: 'Reschedule a scheduled broadcast' })
  reschedule(@Param('id') id: string, @Body() dto: RescheduleBroadcastDto) {
    return this.broadcastService.reschedule(id, dto.scheduledAt);
  }
}
