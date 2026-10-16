import { Controller, Post, Get, Body, Param, UseGuards, Request, Query, Delete, Patch, UseInterceptors, NotFoundException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ContestsService } from './contests.service';
import { CreateContestDto, SettleContestDto, AcceptContestDto, DeclineContestDto, UpdateContestDto, CastVoteDto } from './dto';
import { JwtAuthGuard } from '../auth/guards';
import { Public } from '../../common/decorators/public.decorator';
import { RegionGated } from '../../common/decorators/region-gated.decorator';
import { VotingService } from './services/voting.service';

import { diskStorage } from 'multer';
import { tmpdir } from 'os';
import { FilesInterceptor } from '@nestjs/platform-express';
import { UploadedFiles } from '@nestjs/common';

const upload = diskStorage({
  destination: tmpdir(),
});

@Controller('contests')
@UseGuards(JwtAuthGuard)
export class ContestsController {
  constructor(
    private readonly contestsService: ContestsService,
    private readonly votingService: VotingService,
  ) {}

  @Post()
  @RegionGated()
  create(@Request() req, @Body() dto: CreateContestDto) {
    return this.contestsService.createContest(req.user.sub, dto);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: UpdateContestDto,
  ) {
    return this.contestsService.updateContest(id, req.user.sub, dto);
  }

  @Get('my-contests')
  getUserContests(
    @Request() req,
    @Query() query: { page?: string; limit?: string },
  ) {
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 10;
    return this.contestsService.getUserContests(req.user.sub, { page, limit });
  }

  @Get('highest-stakes')
  getHighestStakes(@Request() req, @Query() query: { categoryId?: string; limit?: string }) {
    const limit = parseInt(query.limit) || 10;
    return this.contestsService.getPublicContests({ 
      page: 1, 
      limit, 
      trending: true, 
      categoryId: query.categoryId,
      currentUserId: req.user.sub,
    });
  }

  @Get()
  getPublicContests(@Request() req, @Query() query: { page?: string; limit?: string; trending?: string; categoryId?: string }) {
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 10;
    const trending = query.trending === 'true';
    return this.contestsService.getPublicContests({ 
      page, 
      limit, 
      trending, 
      categoryId: query.categoryId,
      currentUserId: req.user.sub,
    });
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Get(':id/preview')
  async getPreview(@Param('id') id: string) {
    const preview = await this.contestsService.getContestPreview(id);
    if (!preview) {
      throw new NotFoundException('Contest not available');
    }
    return preview;
  }

  @Get(':id')
  getOne(@Request() req, @Param('id') id: string) {
    return this.contestsService.getContestById(id, req.user.sub);
  }

  @Post(':id/accept')
  @RegionGated()
  accept(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: AcceptContestDto,
  ) {
    return this.contestsService.acceptContest(id, req.user.sub, dto);
  }

  @Post(':id/decline')
  decline(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: DeclineContestDto,
  ) {
    return this.contestsService.declineContest(id, req.user.sub, dto);
  }

  @Delete(':id')
  cancel(@Param('id') id: string, @Request() req) {
    return this.contestsService.cancelContest(id, req.user.sub);
  }

  @Post(':id/start')
  start(@Param('id') id: string, @Request() req) {
    return this.contestsService.startContest(id, req.user.sub);
  }

  // CR-01: `settle` reaches `ContestsService.executePayout` (credits the winner
  // from escrow), so it is a money-moving route and MUST be region-gated. The
  // service performs no region check of its own — it only validates that the
  // winner is an accepted participant.
  @Post(':id/settle')
  @RegionGated()
  // IN-08: explicit per-route cap on this money route (AGENTS.md). 20/min rather
  // than 10 because contests.settlement.e2e-spec.ts issues 14 settle calls from
  // one IP in a single shared per-handler bucket — mirroring the same reason the
  // payments `verify` route is capped at 20 (its suite issues 11).
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  settle(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: SettleContestDto,
  ) {
    return this.contestsService.settleContest(id, req.user.sub, dto);
  }

  @Post(':id/referee/accept')
  acceptReferee(@Param('id') id: string, @Request() req) {
    return this.contestsService.acceptReferee(id, req.user.sub);
  }

  @Post(':id/referee/decline')
  declineReferee(@Param('id') id: string, @Request() req) {
    return this.contestsService.declineReferee(id, req.user.sub);
  }

  // CR-01: a vote can settle the contest and trigger `executePayout` (1v1
  // self-vote, team captain cross-vote, or an absolute-majority vote — see
  // VotingService.evaluateVotes), so it is a money-moving route and MUST be
  // region-gated alongside `settle`.
  @Post(':id/vote')
  @RegionGated()
  // IN-08: explicit per-route cap on this payout-triggering route (AGENTS.md).
  // 30/min because contests.voting.e2e-spec.ts issues 22 vote calls (2 + 5x2 +
  // 5x2) from one IP in a single shared per-handler bucket; still 3x tighter
  // than the global 100 req/60s default.
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  vote(
    @Param('id') id: string,
    @Request() req,
    @Body() dto: CastVoteDto,
  ) {
    return this.votingService.castVote(id, req.user.sub, dto);
  }

  @Get(':id/votes')
  getVotes(@Param('id') id: string) {
    return this.contestsService.getContestVotes(id);
  }

  @Post(':id/dispute')
  @UseInterceptors(FilesInterceptor('evidence', 10, { 
    storage: upload,
    limits: { fileSize: 200 * 1024 * 1024 }
  }))
  dispute(
    @Param('id') id: string,
    @Request() req,
    @Body('description') description: string,
    @UploadedFiles() evidence: Express.Multer.File[],
  ) {
    return this.contestsService.disputeContest(id, req.user.sub, {
      description,
      evidence,
    });
  }

  @Get(':id/dispute')
  getDispute(@Param('id') id: string) {
    return this.contestsService.getDisputeHistory(id);
  }
}
