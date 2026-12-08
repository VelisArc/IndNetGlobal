import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { WorkflowEngineModule } from './workflow-engine.module';
import { Workflow, WorkflowNode, WorkflowEdge } from './entities/workflow.entity';
import { WorkflowExecution } from './entities/workflow-execution.entity';

import { WorkflowTemplateService } from './services/workflow-template.service';
import { WorkflowTemplateController } from './controllers/workflow-template.controller';

import {
  WorkflowTemplate,
  WorkflowTemplateReview,
  WorkflowTemplateInstallation,
  WorkflowTemplateCategoryEntity,
  WorkflowDebugSession,
  WorkflowTestRun,
} from './entities/workflow-template.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkflowTemplate,
      WorkflowTemplateReview,
      WorkflowTemplateInstallation,
      WorkflowTemplateCategoryEntity,
      WorkflowDebugSession,
      WorkflowTestRun,
      Workflow,
      WorkflowNode,
      WorkflowEdge,
      WorkflowExecution,
    ]),
    ScheduleModule.forRoot(),
    forwardRef(() => WorkflowEngineModule),
  ],
  controllers: [WorkflowTemplateController],
  providers: [WorkflowTemplateService],
  exports: [WorkflowTemplateService],
})
export class WorkflowTemplateModule {}