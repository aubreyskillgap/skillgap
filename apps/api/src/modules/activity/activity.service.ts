import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ActivityService {
    constructor(private readonly prisma: PrismaService) {}

    async recordActivity(
        userId: string | null,
        type: string,
        description: string,
        options?: {
          projectId?: string;
          provider?: string;
          referenceId?: string;
          referenceType?: string;
          metadata?: Record<string, any>;
          ip?: string;
          device?: string;
          personal?: boolean;
        },
      ) {
        return this.prisma.activity.create({
          data: {
            userId,
            type,
            description,
            projectId: options?.projectId,
            provider: options?.provider,
            referenceId: options?.referenceId,
            referenceType: options?.referenceType,
            metadata: options?.metadata ?? {},
            ipAddress: options?.ip,
            userAgent: options?.device,
            personal: options?.personal ?? false,
          },
        })
    }
}
