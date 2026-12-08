import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  BpmnProcessDefinition,
  BpmnProcessInstance,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AdvancedWorkflowBpmnService } from './services/advanced-workflow-bpmn.service';
import { AdvancedWorkflowBpmnController } from './controllers/advanced-workflow-bpmn.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BpmnProcessDefinition,
      BpmnProcessInstance,
      Organization,
      User,
    ]),
  ],
  controllers: [AdvancedWorkflowBpmnController],
  providers: [AdvancedWorkflowBpmnService],
  exports: [AdvancedWorkflowBpmnService],
})
export class AdvancedWorkflowBpmnModule {}
