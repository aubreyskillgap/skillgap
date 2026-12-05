import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { paginate } from '../../common/utils/paginator';

@Injectable()
export class BlocksService {
  constructor(private prisma: PrismaService) {}

  async blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException('You cannot block yourself');
    }

    const blockedUser = await this.prisma.user.findUnique({
      where: { id: blockedId },
    });

    if (!blockedUser) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: {
          blockerId,
          blockedId,
        },
      },
      update: {},
      create: {
        blockerId,
        blockedId,
      },
    });
  }

  async unblockUser(blockerId: string, blockedId: string) {
    try {
      return await this.prisma.userBlock.delete({
        where: {
          blockerId_blockedId: {
            blockerId,
            blockedId,
          },
        },
      });
    } catch (error) {
      throw new NotFoundException('Block record not found');
    }
  }

  async getBlockedUsers(userId: string, pagination: PaginationDto) {
    const { page, perPage } = pagination;

    return paginate(
      this.prisma,
      'userBlock',
      {
        where: { blockerId: userId },
        include: {
          blocked: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      { page, perPage },
    );
  }

  /**
   * Returns a combined list of IDs of users who have blocked the current user
   * and IDs of users the current user has blocked.
   */
  async getMutualBlockIds(userId: string): Promise<string[]> {
    const [blocksSent, blocksReceived] = await Promise.all([
      this.prisma.userBlock.findMany({
        where: { blockerId: userId },
        select: { blockedId: true },
      }),
      this.prisma.userBlock.findMany({
        where: { blockedId: userId },
        select: { blockerId: true },
      }),
    ]);

    const sentIds = blocksSent.map((b) => b.blockedId);
    const receivedIds = blocksReceived.map((b) => b.blockerId);

    return Array.from(new Set([...sentIds, ...receivedIds]));
  }
}
