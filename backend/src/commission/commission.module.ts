import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { CrmDeal } from '../crm/entities/crm-deal.entity';

import { CommissionAdjustment } from './entities/commission-adjustment.entity';
import { CommissionClawback } from './entities/clawback.entity';
import { CommissionPayout } from './entities/commission-payout.entity';
import { CommissionPlan } from './entities/commission-plan.entity';
import { CommissionQuota } from './entities/commission-quota.entity';
import { CommissionStatement } from './entities/commission-statement.entity';
import { CommissionTier } from './entities/commission-tier.entity';
import { CommissionController } from './commission.controller';
import { CommissionService } from './commission.service';

/**
 * Sales compensation: graduated commission ladders, per-seller quotas, period
 * statements, claw-backs and payouts.
 *
 * Revenue is read from the CRM deal table (registered directly, not by
 * importing CrmModule) so the module stays a leaf and cannot create an import
 * cycle with the CRM domain.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      CommissionPlan,
      CommissionTier,
      CommissionQuota,
      CommissionStatement,
      CommissionAdjustment,
      CommissionPayout,
      CommissionClawback,
      CrmDeal,
    ]),
    AuditModule,
  ],
  controllers: [CommissionController],
  providers: [CommissionService],
  exports: [CommissionService],
})
export class CommissionModule {}