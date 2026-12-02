import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { ContractIntelligenceService } from './services/contract-intelligence.service';
import { ContractIntelligenceController } from './controllers/contract-intelligence.controller';
import { ContractIntelligenceAnalysis } from './entities/contract-intelligence.entity';
import { ContractIntelligenceInsight } from './entities/contract-intelligence.entity';
import { ContractClauseLibrary } from './entities/contract-intelligence.entity';
import { ContractNegotiationPlaybook } from './entities/contract-intelligence.entity';
import { ContractBenchmarkData } from './entities/contract-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { AiModule } from '../ai/ai.module';
import { ComplianceAdvancedModule } from '../compliance-advanced/compliance-advanced.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ContractIntelligenceAnalysis,
      ContractIntelligenceInsight,
      ContractClauseLibrary,
      ContractNegotiationPlaybook,
      ContractBenchmarkData,
      Organization,
      User,
      Contract,
      Supplier,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => AiModule),
    forwardRef(() => ComplianceAdvancedModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [ContractIntelligenceController],
  providers: [ContractIntelligenceService],
  exports: [ContractIntelligenceService],
})
export class ContractIntelligencePlatformModule {}