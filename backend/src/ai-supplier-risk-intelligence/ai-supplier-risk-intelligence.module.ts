import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AISupplierRiskIntelligenceService } from './services/ai-supplier-risk-intelligence.service';
import { AISupplierRiskIntelligenceController } from './controllers/ai-supplier-risk-intelligence.controller';
import { AISupplierRiskIntelligenceEntities } from './entities/ai-supplier-risk-intelligence.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LLMOrchestrationModule } from '../llm-orchestration/llm-orchestration.module';
import { IamModule } from '../iam/iam.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(AISupplierRiskIntelligenceEntities),
    AuditModule,
    NotificationsModule,
    forwardRef(() => LLMOrchestrationModule),
    IamModule,
    PublicProfileModule,
  ],
  controllers: [AISupplierRiskIntelligenceController],
  providers: [AISupplierRiskIntelligenceService],
  exports: [AISupplierRiskIntelligenceService, TypeOrmModule],
})
export class AISupplierRiskIntelligenceModule {}