import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CloudAccount,
  CloudResource,
  CostEntry,
  OptimizationRecommendation,
  Budget,
  CostAnomaly,
  CostReport,
} from './entities/finops.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CloudAccount,
      CloudResource,
      CostEntry,
      OptimizationRecommendation,
      Budget,
      CostAnomaly,
      CostReport,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [],
  exports: [],
})
export class FinopsModule {}