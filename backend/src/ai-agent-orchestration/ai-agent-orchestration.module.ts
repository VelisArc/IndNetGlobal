import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { AiAgentOrchestrationService } from './services/ai-agent-orchestration.service';
import { AiAgentCollaborationService } from './services/ai-agent-collaboration.service';
import { AiAgentFinetuningService } from './services/ai-agent-finetuning.service';
import { AiAgentOrchestrationController } from './controllers/ai-agent-orchestration.controller';
import { AiAgentFinetuningController } from './controllers/ai-agent-finetuning.controller';

import {
  AiAgent,
  AiAgentExecution,
  AiAgentWorkflow,
  AiAgentWorkflowExecution,
  AiAgentMemory,
  AiAgentTool,
  AiAgentConversation,
  AiAgentMessage,
  AiAgentTemplate,
  AiAgentAnalytics,
  AiAgentCollaboration,
  AiAgentCollaborationExecution,
  AiAgentCollaborationMessage,
  AiAgentCollaborationTemplate,
  AiAgentFinetuningJob,
  AiAgentFinetuningDataset,
  AiAgentFinetuningEvaluation,
  AiAgentModelRegistry,
  AiAgentPromptTemplate,
  AiAgentCostOptimization,
  AiAgentRegistry,
} from './entities/index';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAgent,
      AiAgentExecution,
      AiAgentWorkflow,
      AiAgentWorkflowExecution,
      AiAgentMemory,
      AiAgentTool,
      AiAgentConversation,
      AiAgentMessage,
      AiAgentTemplate,
      AiAgentAnalytics,
      AiAgentCollaboration,
      AiAgentCollaborationExecution,
      AiAgentCollaborationMessage,
      AiAgentCollaborationTemplate,
      AiAgentFinetuningJob,
      AiAgentFinetuningDataset,
      AiAgentFinetuningEvaluation,
      AiAgentModelRegistry,
      AiAgentPromptTemplate,
      AiAgentCostOptimization,
      AiAgentRegistry,
    ]),
    ScheduleModule.forRoot(),
  ],
  controllers: [AiAgentOrchestrationController, AiAgentFinetuningController],
  providers: [
    AiAgentOrchestrationService,
    AiAgentCollaborationService,
    AiAgentFinetuningService,
  ],
  exports: [
    AiAgentOrchestrationService,
    AiAgentCollaborationService,
    AiAgentFinetuningService,
  ],
})
export class AiAgentOrchestrationModule {}