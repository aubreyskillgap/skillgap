import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

interface AuditLogOptions {
  userId?: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'SOFT_DELETE' | 'RESTORE';
  oldData?: any;
  newData?: any;
  metadata?: any;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record a system audit log entry
   */
  async log(options: AuditLogOptions) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          userId: options.userId,
          entityType: options.entityType,
          entityId: options.entityId,
          action: options.action,
          oldData: options.oldData || {},
          newData: options.newData || {},
          metadata: options.metadata || {},
          ipAddress: options.ipAddress,
          userAgent: options.userAgent,
        },
      });
    } catch (error) {
      // We don't want audit logging failures to crash the main request
      console.error('Failed to write audit log:', error);
    }
  }
}
