import { Module } from '@nestjs/common';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { MediaModule } from '../media/media.module';
import { AuditService } from './audit.service';

@Module({
  imports: [PrismaModule, MediaModule],
  controllers: [CategoriesController],
  providers: [CategoriesService, AuditService],
  exports: [CategoriesService, AuditService],
})
export class CategoriesModule {}
