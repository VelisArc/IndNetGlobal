import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { AdvancedContractIntelligenceService } from './services/advanced-contract-intelligence.service';
import { AdvancedContractIntelligenceController } from './controllers/advanced-contract-intelligence.controller';
import { AdvancedContractIntelligenceEntities } from './entities/advanced-contract-intelligence.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LLMOrchestrationModule } from '../llm-orchestration/llm-orchestration.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(AdvancedContractIntelligenceEntities),
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => LLMOrchestrationModule),
    IamModule,
  ],
  controllers: [AdvancedContractIntelligenceController],
  providers: [AdvancedContractIntelligenceService],
  exports: [AdvancedContractIntelligenceService, TypeOrmModule],
})
export class AdvancedContractIntelligenceModule {}