import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  WorkflowDefinitionEntity,
  WorkflowVersionEntity,
  WorkflowInstanceEntity,
  WorkflowTaskEntity,
  WorkflowTaskHistoryEntity,
  WorkflowTaskCommentEntity,
  WorkflowTaskAttachmentEntity,
  WorkflowExecutionLogEntity,
  WorkflowVariableEntity,
  WorkflowDecisionTableEntity,
  WorkflowJobEntity,
  WorkflowDeploymentEntity,
} from './entities/workflow-orchestration.entity';

import { WorkflowOrchestrationService } from './services/workflow-orchestration.service';
import { WorkflowOrchestrationController } from './controllers/workflow-orchestration.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { DocumentModule } from '../document/document.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkflowDefinitionEntity,
      WorkflowVersionEntity,
      WorkflowInstanceEntity,
      WorkflowTaskEntity,
      WorkflowTaskHistoryEntity,
      WorkflowTaskCommentEntity,
      WorkflowTaskAttachmentEntity,
      WorkflowExecutionLogEntity,
      WorkflowVariableEntity,
      WorkflowDecisionTableEntity,
      WorkflowJobEntity,
      WorkflowDeploymentEntity,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    NotificationsModule,
    forwardRef(() => AiMlModule),
    DocumentModule,
  ],
  controllers: [WorkflowOrchestrationController],
  providers: [WorkflowOrchestrationService],
  exports: [WorkflowOrchestrationService],
})
export class WorkflowOrchestrationModule {}
