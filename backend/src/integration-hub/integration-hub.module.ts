import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  IntegrationHub,
  IntegrationConnection,
  IntegrationFlow,
  IntegrationExecution,
  IntegrationTemplate,
  IntegrationWebhook,
  IntegrationSync,
  IntegrationMapping,
} from './entities';
import { IntegrationEventLog } from './entities/integration.entity';
import { IntegrationHubController } from './controllers/integration-hub.controller';
import { IntegrationsHubService } from './services/integration-hub.service';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationHub,
      IntegrationConnection,
      IntegrationFlow,
      IntegrationExecution,
      IntegrationTemplate,
      IntegrationWebhook,
      IntegrationSync,
      IntegrationMapping,
      IntegrationEventLog,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => WorkflowEngineModule),
    forwardRef(() => StorageModule),
  ],
  controllers: [IntegrationHubController],
  providers: [IntegrationsHubService],
  exports: [IntegrationsHubService],
})
export class IntegrationHubModule {}
