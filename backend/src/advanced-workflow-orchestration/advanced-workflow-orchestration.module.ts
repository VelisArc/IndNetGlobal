import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';
import { WorkflowDefinition } from '../workflow-engine/entities/workflow-definition.entity';
import { WorkflowExecution } from '../workflow-engine/entities/workflow-execution.entity';

import {
  WorkflowTemplate,
  WorkflowVersion,
  WorkflowDebugSession,
  DebugStep,
  WorkflowPerformanceMetric,
  WorkflowCollaboration,
  WorkflowComment,
  WorkflowReview,
  WorkflowScheduleAdvanced,
  ScheduleExecution,
  ScheduleCalendarException,
  WorkflowWebhook,
  WebhookDelivery,
  WebhookDeadLetter,
  MarketplaceListing,
  MarketplaceInstallation,
  MarketplaceReview,
  MarketplaceCollection,
} from './entities';

import { AdvancedWorkflowOrchestrationService } from './services/advanced-workflow-orchestration.service';
import { AdvancedWorkflowOrchestrationController } from './controllers/advanced-workflow-orchestration.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 30000, maxRedirects: 0 }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      WorkflowTemplate,
      WorkflowVersion,
      WorkflowDebugSession,
      DebugStep,
      WorkflowPerformanceMetric,
      WorkflowCollaboration,
      WorkflowComment,
      WorkflowReview,
      WorkflowScheduleAdvanced,
      ScheduleExecution,
      ScheduleCalendarException,
      WorkflowWebhook,
      WebhookDelivery,
      WebhookDeadLetter,
      MarketplaceListing,
      MarketplaceInstallation,
      MarketplaceReview,
      MarketplaceCollection,
      WorkflowDefinition,
      WorkflowExecution,
    ]),
    AuditModule,
    NotificationsModule,
    forwardRef(() => WorkflowEngineModule),
  ],
  controllers: [AdvancedWorkflowOrchestrationController],
  providers: [AdvancedWorkflowOrchestrationService],
  exports: [AdvancedWorkflowOrchestrationService],
})
export class AdvancedWorkflowOrchestrationModule {}