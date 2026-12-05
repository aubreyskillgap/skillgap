import { Injectable, BadRequestException, NotFoundException, ConflictException, forwardRef, Inject } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { MailService } from '../../mail/mail.service';
import { ContestsService } from '../contests.service';
import { CastVoteDto } from '../dto';
import { DisputesService } from '../../disputes/disputes.service';
import { EventsGateway } from '../../events/events.gateway';
import { formatCurrency } from '../../../common/utils/currency';

@Injectable()
export class VotingService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private mailService: MailService,
    private disputesService: DisputesService,
    private eventsGateway: EventsGateway,
    @Inject(forwardRef(() => ContestsService))
    private contestsService: ContestsService,
  ) {}

  async castVote(contestId: string, voterId: string, dto: CastVoteDto) {
    const { selectedWinnerId } = dto;

    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: {
        participants: true,
        votes: true,
        teams: {
          include: {
            participants: true
          }
        },
      },
    });

    if (!contest) throw new NotFoundException('Contest not found');
    if (contest.settled) throw new BadRequestException('Contest already settled');
    if (contest.state !== 'active' && contest.state !== 'voting') {
      throw new BadRequestException('Contest is not in an active or voting state');
    }

    // Eligibility check
    const eligibleVoterIds = await this.getEligibleVoterIds(contest);
    if (!eligibleVoterIds.includes(voterId)) {
      throw new BadRequestException('You are not eligible to vote in this contest');
    }

    if (!eligibleVoterIds.includes(selectedWinnerId)) {
      throw new BadRequestException('Selected winner is not a valid participant/captain');
    }

    // Duplicate vote check
    const existingVote = contest.votes.find(v => v.voterId === voterId);
    if (existingVote) throw new ConflictException('You have already voted');

    // Record the vote
    const result = await this.prisma.$transaction(async (tx) => {
      // The `@@unique([contestId, voterId])` DB constraint is the true
      // concurrency guard; the pre-check above is only a fast path. Wrap ONLY
      // this create so the resulting P2002 maps to a handled 409 and no
      // unrelated unique violation is mislabelled (D-10/D-11). Because this is
      // the first statement, a duplicate rolls the whole vote tx back.
      try {
        await tx.contestVote.create({
          data: {
            contestId,
            voterId,
            selectedWinnerId,
          },
        });
      } catch (error) {
        if ((error as { code?: string })?.code === 'P2002') {
          throw new ConflictException('You have already voted');
        }
        throw error;
      }

      // Update contest state if first vote
      let updateData: any = {};
      if (contest.state === 'active') {
        updateData.state = 'voting';
        updateData.votingStartedAt = new Date();
      }

      const updatedContest = await tx.contest.update({
        where: { id: contestId },
        data: updateData,
        include: { 
          votes: true, 
          participants: { include: { user: true } }, 
          teams: {
            include: {
              participants: { include: { user: true } }
            }
          },
          category: true,
        },
      });

      const evaluationResult = await this.evaluateVotes(updatedContest, tx);

      return { updatedContest, evaluationResult };
    }, { timeout: 15000 });

    const { updatedContest, evaluationResult } = result;

    // If voting just started, notify other participants (Outside Transaction)
    if (updatedContest.state === 'voting' && contest.state === 'active') {
      const otherParticipants = updatedContest.participants.filter(p => p.userId !== voterId);
      for (const participant of otherParticipants) {
        this.notificationsService.create(participant.userId, {
          header: 'Voting Started',
          info: `Voting has started for your contest. You have 30 minutes to cast your vote.`,
          type: 'voting_started',
          contestId: contest.id,
        }).catch(err => console.error('Failed to send voting notification:', err));
      }
    }

    // Emit real-time update
    this.eventsGateway.emitToContest(contestId, 'vote:cast', {
      contestId,
      voterId,
      selectedWinnerId,
      totalVotes: updatedContest.votes.length,
      eligibleVoters: (await this.getEligibleVoterIds(updatedContest)).length,
      action: evaluationResult.action,
    });

    return evaluationResult;
  }

  async evaluateVotes(contest: any, tx?: any) {
    const votes = contest.votes;
    const eligibleVoterIds = await this.getEligibleVoterIds(contest);
    const totalEligible = eligibleVoterIds.length;

    // RULE 1: Self-vote in 1v1 (against own interest)
    if (!contest.isGroup && !contest.isTeamBased) {
      const latestVote = votes[votes.length - 1];
      if (latestVote.voterId !== latestVote.selectedWinnerId) {
        // Voted for opponent → immediate payout
        return {
          action: 'settled',
          data: await this.contestsService.executePayout(contest.id, latestVote.selectedWinnerId, undefined, tx),
        };
      }
    }
    
    // Team-based self-vote (captain votes for other team)
    if (contest.isTeamBased) {
        const latestVote = votes[votes.length - 1];
        const voterTeam = contest.teams.find(t => t.captainId === latestVote.voterId);
        const selectedWinnerTeam = contest.teams.find(t => t.captainId === latestVote.selectedWinnerId || t.id === latestVote.selectedWinnerId);
        
        if (voterTeam && selectedWinnerTeam && voterTeam.id !== selectedWinnerTeam.id) {
            // Captain voted for opposite team -> immediate payout
            return {
                action: 'settled',
                data: await this.contestsService.executePayout(contest.id, latestVote.selectedWinnerId, selectedWinnerTeam.id, tx),
            };
        }
    }

    // Count votes for each candidate
    const voteCounts: Record<string, number> = {};
    for (const v of votes) {
      voteCounts[v.selectedWinnerId] = (voteCounts[v.selectedWinnerId] || 0) + 1;
    }

    let maxVotes = 0;
    let leadingCandidate: string | null = null;
    for (const [id, count] of Object.entries(voteCounts)) {
      if (count > maxVotes) {
        maxVotes = count;
        leadingCandidate = id;
      }
    }

    // Is there an absolute majority? (Strictly greater than 50% of ALL eligible voters)
    const hasAbsoluteMajority = maxVotes > totalEligible / 2;

    if (hasAbsoluteMajority && leadingCandidate) {
      // Clear absolute majority reached! Settle immediately.
      return {
        action: 'settled',
        data: await this.contestsService.executePayout(contest.id, leadingCandidate, this.getTeamIdForWinner(contest, leadingCandidate), tx),
      };
    }

    // Check if everyone has voted and there is STILL no absolute majority (e.g. tie or heavily split)
    if (votes.length === totalEligible) {
      const dispute = await this.createDisputeFromVoting(contest, votes, 'no_clear_majority', tx);
      return { action: 'dispute_created', data: dispute };
    }

    // Otherwise, still waiting for more votes...
    return { action: 'vote_recorded' };
  }

  async handleVotingTimeout(contest: any) {
    if (contest.votes.length === 0) return; // Should not happen if state is 'voting'

    return this.prisma.$transaction(async (tx) => {
      // Re-fetch contest within transaction to ensure it's still in 'voting' state
      const freshContest = await tx.contest.findUnique({
        where: { id: contest.id },
        include: { 
            votes: true, 
            participants: { include: { user: true } }, 
            teams: { include: { participants: { include: { user: true } } } },
            category: true,
        }
      });

      if (!freshContest || freshContest.state !== 'voting') return;

      // Count votes to find simple plurality
      const voteCounts: Record<string, number> = {};
      for (const v of freshContest.votes) {
        voteCounts[v.selectedWinnerId] = (voteCounts[v.selectedWinnerId] || 0) + 1;
      }

      let maxVotes = 0;
      let leadingCandidate: string | null = null;
      for (const [id, count] of Object.entries(voteCounts)) {
        if (count > maxVotes) {
          maxVotes = count;
          leadingCandidate = id;
        }
      }

      // Check if there is a unique winner among the cast votes
      const winnersWithMax = Object.keys(voteCounts).filter(id => voteCounts[id] === maxVotes);

      if (winnersWithMax.length === 1 && leadingCandidate) {
        // Simple plurality reached among those who bothered to vote → payout
        return this.contestsService.executePayout(freshContest.id, leadingCandidate, this.getTeamIdForWinner(freshContest, leadingCandidate), tx);
      } else {
        // Disagreement / Tie at timeout → dispute
        return this.createDisputeFromVoting(freshContest, freshContest.votes, 'timeout_tied_or_no_votes', tx);
      }
    }, { timeout: 15000 });
  }

  private async createDisputeFromVoting(contest: any, votes: any[], reason: string, tx?: any) {
      const client = tx || this.prisma;
      
      const dispute = await this.disputesService.create({
        contestId: contest.id,
        hostId: contest.hostId,
        opponentId: contest.opponentId || (votes.find(v => v.voterId !== contest.hostId)?.voterId) || contest.hostId,
        game: contest.game || 'Contest',
        description: `Automatic dispute: ${reason.replace(/_/g, ' ')}`,
        stake: contest.escrowTotal,
        reason: reason,
      }, tx);
      
      // Create initial dispute message
      await this.disputesService.createMessage(dispute.id, null, `Automatic dispute: ${reason.replace(/_/g, ' ')}`, [], tx);
      
      await client.contest.update({
        where: { id: contest.id },
        data: { state: 'disputed' }
      });
      
      // Notify participants and referee
      const recipients = [...contest.participants.map(p => p.user)];
      if (contest.refereeId) {
          const referee = await this.prisma.user.findUnique({ where: { id: contest.refereeId } });
          if (referee) recipients.push(referee);
      }

      for (const user of recipients) {
          await this.notificationsService.create(user.id, {
              header: 'Contest Disputed',
              info: `The contest has been moved to dispute due to ${reason.replace(/_/g, ' ')}.`,
              type: 'contest_disputed',
              contestId: contest.id,
          });

          await this.mailService.queueMail({
              to: user.email,
              subject: 'Contest Disputed - SkillGap',
              templateName: 'contest-status',
              context: {
                  title: 'Contest Disputed',
                  statusLabel: 'Disputed',
                  statusClass: 'declined', // Use orange/yellow color
                  message: `The contest has been moved to dispute because of: ${reason.replace(/_/g, ' ')}. Our team will review the results.`,
                  categoryName: contest.category?.name || 'Contest',
                  stake: formatCurrency(contest.escrowTotal),
                  contestId: contest.id,
                  currentYear: new Date().getFullYear(),
              }
          });
      }
      
      return dispute;
  }

  private async getEligibleVoterIds(contest: any): Promise<string[]> {
    if (contest.isTeamBased) {
      return contest.teams.map(t => t.captainId).filter(id => !!id);
    }
    return contest.participants.filter(p => p.status === 'accepted').map(p => p.userId);
  }

  private getTeamIdForWinner(contest: any, winnerId: string): string | undefined {
    if (!contest.isTeamBased) return undefined;
    const winningTeam = contest.teams.find(t => t.captainId === winnerId || t.participants.some(p => p.userId === winnerId));
    return winningTeam?.id;
  }
}
