import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import { SagaOrchestrationService } from './saga-orchestration.service';
import { SagaOrchestrationController } from './saga-orchestration.controller';
import { SagaInstance } from './entities/saga-instance.entity';
import { SagaStepExecution } from './entities/saga-step.entity';
import { SagaCompensationLog } from './entities/saga-compensation.entity';
import { SagaDefinitionRegistry } from './saga-definition.registry';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SagaInstance, SagaStepExecution, SagaCompensationLog, Organization, User]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [SagaOrchestrationController],
  providers: [SagaOrchestrationService, SagaDefinitionRegistry],
  exports: [SagaOrchestrationService, SagaDefinitionRegistry],
})
export class SagaOrchestrationModule {
  constructor(private readonly registry: SagaDefinitionRegistry) {
    registry.loadDefaultDefinitions();
  }
}
