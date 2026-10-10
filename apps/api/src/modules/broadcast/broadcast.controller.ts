import {
  Body,
  Controller,
  Get,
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
import { CreateBroadcastDto } from './dto/create-broadcast.dto';
import { BroadcastService } from './services/broadcast.service';

type AuthedRequest = { user: { sub: string } };

/**
 * Broadcast admin surface (NOTF-01/NOTF-02). Thin handlers return RAW data — the
 * global `TransformInterceptor` owns the envelope. Every route is permission-gated
 * by `manage notifications` (D-21 / T-05-01 / T-05-10).
 *
 * Route order: static GET routes are declared before any dynamic `:id` route
 * (added by Plan 05-04) so `recipients/count` and `audience` are not shadowed.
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

  @Post()
  @Permissions('manage notifications')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ResponseMessage('Broadcast queued')
  @ApiOperation({ summary: 'Compose and send a broadcast' })
  @ApiResponse({ status: 201, description: 'Broadcast persisted and queued' })
  @ApiResponse({ status: 400, description: 'No eligible recipients' })
  create(@Request() req: AuthedRequest, @Body() dto: CreateBroadcastDto) {
    return this.broadcastService.create(req.user.sub, dto);
  }
}
