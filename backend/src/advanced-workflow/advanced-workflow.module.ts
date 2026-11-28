import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { WorkflowDefinition } from './entities/advanced-workflow.entity';
import { WorkflowNode } from './entities/advanced-workflow.entity';
import { WorkflowTransition } from './entities/advanced-workflow.entity';
import { WorkflowInstance } from './entities/advanced-workflow.entity';
import { WorkflowTask } from './entities/advanced-workflow.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { AdvancedWorkflowEngineService } from './services/advanced-workflow-engine.service';
import { AdvancedWorkflowController } from './advanced-workflow.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkflowDefinition,
      WorkflowNode,
      WorkflowTransition,
      WorkflowInstance,
      WorkflowTask,
      Organization,
      User,
    ]),
    IamModule,
    NotificationsModule,
    DocumentModule,
    AuditModule,
    EntitlementsModule,
    AiMlModule,
    ScheduleModule,
    EventEmitterModule,
  ],
  controllers: [AdvancedWorkflowController],
  providers: [AdvancedWorkflowEngineService],
  exports: [AdvancedWorkflowEngineService],
})
export class AdvancedWorkflowModule {}