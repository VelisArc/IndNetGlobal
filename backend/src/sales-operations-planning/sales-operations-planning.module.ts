import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  SOPPlan,
  SOPDemandData,
  SOPSupplyData,
  SOPScenario,
  SOPMeeting,
  SOPKPITracking,
  SOPReconciliation,
  SOPExecutionTracking,
} from './entities';
import { SopCycle } from './entities/sop-cycle.entity';
import { DemandPlan } from './entities/demand-plan.entity';
import { SupplyPlan } from './entities/supply-plan.entity';
import { GapAnalysis } from './entities/gap-analysis.entity';
import { SopScenario } from './entities/sop-scenario.entity';
import { ConsensusDecision } from './entities/consensus-decision.entity';
import { KpiSnapshot } from './entities/kpi-snapshot.entity';

import { SalesOperationsPlanningService } from './sales-operations-planning.service';
import { SalesOperationsPlanningController } from './sales-operations-planning.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { AdvancedAnalyticsPlatformModule } from '../advanced-analytics-platform/advanced-analytics-platform.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SOPPlan,
      SOPDemandData,
      SOPSupplyData,
      SOPScenario,
      SOPMeeting,
      SOPKPITracking,
      SOPReconciliation,
      SOPExecutionTracking,
      SopCycle,
      DemandPlan,
      SupplyPlan,
      GapAnalysis,
      SopScenario,
      ConsensusDecision,
      KpiSnapshot,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    WebhooksModule,
    NotificationsModule,
    AuthModule,
    ForecastingModule,
    InventoryModule,
    ProcurementModule,
    AdvancedAnalyticsPlatformModule,
  ],
  controllers: [SalesOperationsPlanningController],
  providers: [SalesOperationsPlanningService],
  exports: [SalesOperationsPlanningService],
})
export class SalesOperationsPlanningModule {}