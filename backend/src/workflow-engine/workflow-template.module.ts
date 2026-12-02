import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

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
    ]),
    ScheduleModule.forRoot(),
  ],
  controllers: [WorkflowTemplateController],
  providers: [WorkflowTemplateService],
  exports: [WorkflowTemplateService],
})
export class WorkflowTemplateModule {}