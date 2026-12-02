import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { SupplierLifecycleManagementService } from './services/supplier-lifecycle-management.service';
import { SupplierLifecycleManagementController } from './controllers/supplier-lifecycle-management.controller';
import {
  Supplier,
  SupplierLifecycle,
  SupplierQualification,
  SupplierOnboarding,
  SupplierPerformance,
  SupplierDevelopment,
  SupplierRelationship,
  SupplierRisk,
  SupplierSegmentation,
  SupplierContract,
  SupplierExit,
} from './entities/index';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../ai/ai.module';
import { ActivityModule } from '../activity/activity.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SupplierDevelopmentModule } from '../supplier-development/supplier-development.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { RiskModule } from '../risk/risk.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Supplier,
      SupplierLifecycle,
      SupplierQualification,
      SupplierOnboarding,
      SupplierPerformance,
      SupplierDevelopment,
      SupplierRelationship,
      SupplierRisk,
      SupplierSegmentation,
      SupplierContract,
      SupplierExit,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => AiModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SupplierDevelopmentModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => ComplianceModule),
    forwardRef(() => RiskModule),
  ],
  controllers: [SupplierLifecycleManagementController],
  providers: [SupplierLifecycleManagementService],
  exports: [SupplierLifecycleManagementService],
})
export class SupplierLifecycleManagementModule {}