import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AIAgentOrchestrationController } from './ai-multi-agent-orchestration.controller';
import { AIAgentOrchestrationService } from './ai-multi-agent-orchestration.service';
import { AIAgentEntities } from './entities/ai-multi-agent-orchestration.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LLMOrchestrationModule } from '../llm-orchestration/llm-orchestration.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(AIAgentEntities),
    AuditModule,
    NotificationsModule,
    LLMOrchestrationModule,
  ],
  controllers: [AIAgentOrchestrationController],
  providers: [AIAgentOrchestrationService],
  exports: [AIAgentOrchestrationService],
})
export class AIAgentOrchestrationModule {}