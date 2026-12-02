import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { PredictiveRiskIntelligenceService } from './services/predictive-risk.service';
import { PredictiveRiskIntelligenceController } from './controllers/predictive-risk.controller';
import { PredictiveRiskAssessment } from './entities/predictive-risk.entity';
import { PredictiveRiskModel } from './entities/predictive-risk.entity';
import { PredictiveRiskAlert } from './entities/predictive-risk.entity';
import { PredictiveRiskScenario } from './entities/predictive-risk.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { AiModule } from '../ai/ai.module';
import { InventoryOptimizationModule } from '../inventory-optimization/inventory-optimization.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { ComplianceAdvancedModule } from '../compliance-advanced/compliance-advanced.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PredictiveRiskAssessment,
      PredictiveRiskModel,
      PredictiveRiskAlert,
      PredictiveRiskScenario,
      Organization,
      User,
      Supplier,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => AiModule),
    forwardRef(() => InventoryOptimizationModule),
    forwardRef(() => ForecastingModule),
    forwardRef(() => ComplianceAdvancedModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [PredictiveRiskIntelligenceController],
  providers: [PredictiveRiskIntelligenceService],
  exports: [PredictiveRiskIntelligenceService],
})
export class PredictiveRiskIntelligenceModule {}