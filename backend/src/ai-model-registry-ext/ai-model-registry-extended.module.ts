import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { AiModelRegistryExtendedService } from './ai-model-registry-extended.service';
import { AiModelRegistryExtendedController } from './ai-model-registry-extended.controller';
import {
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
} from './entities/model-monitoring.entity';
import {
  ModelRetrainingJob,
  ModelAutoRetrainPolicy,
} from './entities/model-retraining.entity';
import {
  ModelGovernanceRequirement,
  ModelComplianceAudit,
  ModelAccessLog,
} from './entities/model-governance.entity';
import {
  ModelCost,
  CostOptimizationRecommendation,
  ModelPricingTier,
} from './entities/model-costs.entity';
import { ModelEntity } from '../ai-model-registry/entities/model.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ModelEntity,
      ModelMonitoringConfig,
      ModelPerformanceSnapshot,
      ModelRetrainingJob,
      ModelAutoRetrainPolicy,
      ModelGovernanceRequirement,
      ModelComplianceAudit,
      ModelAccessLog,
      ModelCost,
      CostOptimizationRecommendation,
      ModelPricingTier,
    ]),
    ScheduleModule.forFeature(),
  ],
  controllers: [AiModelRegistryExtendedController],
  providers: [AiModelRegistryExtendedService],
  exports: [AiModelRegistryExtendedService, TypeOrmModule],
})
export class AiModelRegistryExtModule {}