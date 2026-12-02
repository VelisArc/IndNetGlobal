import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkflowDefinitionController } from './controllers/workflow-definition.controller';
import { WorkflowEngineController } from './controllers/workflow-engine.controller';
import {
  NodeExecution,
  Workflow,
  WorkflowApproval,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowExecution,
  WorkflowNode,
  WorkflowSchedule,
  WorkflowStep,
  WorkflowTask,
  WorkflowTaskAttachment,
  WorkflowTaskComment,
  WorkflowVersion,
} from './entities';
import { WorkflowDefinitionService } from './services/workflow-definition.service';
import { WorkflowEngineService } from './services/workflow-engine.service';

/**
 * Workflow engine.
 *
 * Every table of the module is registered exactly once:
 *  workflow_definitions, workflow_executions, workflow_steps, workflow_approvals,
 *  workflows, workflow_versions, workflow_nodes, workflow_edges, node_executions,
 *  workflow_tasks, workflow_task_comments, workflow_task_attachments,
 *  workflow_schedules.
 */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 30_000, maxRedirects: 0 }),
    TypeOrmModule.forFeature([
      WorkflowDefinition,
      WorkflowExecution,
      WorkflowStep,
      WorkflowApproval,
      Workflow,
      WorkflowVersion,
      WorkflowNode,
      WorkflowEdge,
      NodeExecution,
      WorkflowTask,
      WorkflowTaskComment,
      WorkflowTaskAttachment,
      WorkflowSchedule,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [WorkflowDefinitionController, WorkflowEngineController],
  providers: [WorkflowDefinitionService, WorkflowEngineService],
  exports: [WorkflowDefinitionService, WorkflowEngineService],
})
export class WorkflowEngineModule {}
