import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AiAgentOrchestrationModule } from '../ai-agent-orchestration/ai-agent-orchestration.module';

import { AiGovernanceService } from './services/ai-governance.service';
import { AiGovernanceController } from './controllers/ai-governance.controller';

import {
  AiModel,
  AiModelAudit,
  AiModelPolicy,
  AiModelIncident,
  AiPromptTemplate,
  AiCostOptimization,
  AiRegistry,
} from './entities/ai-governance.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiModel,
      AiModelAudit,
      AiModelPolicy,
      AiModelIncident,
      AiPromptTemplate,
      AiCostOptimization,
      AiRegistry,
    ]),
    ScheduleModule.forRoot(),
    forwardRef(() => AiAgentOrchestrationModule),
  ],
  controllers: [AiGovernanceController],
  providers: [AiGovernanceService],
  exports: [AiGovernanceService],
})
export class AiGovernanceModule {}