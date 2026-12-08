import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AnalyticsDataset, AnalyticsQuery } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { UnifiedAnalyticsService } from './services/unified-analytics.service';
import { UnifiedAnalyticsController } from './controllers/unified-analytics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AnalyticsDataset,
      AnalyticsQuery,
      Organization,
      User,
    ]),
  ],
  controllers: [UnifiedAnalyticsController],
  providers: [UnifiedAnalyticsService],
  exports: [UnifiedAnalyticsService],
})
export class UnifiedAnalyticsModule {}
