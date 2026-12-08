import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IntegrationHubService } from './services/integration-hub.service';
import { IntegrationHubController } from './controllers/integration-hub.controller';
import {
  ConnectorEntity,
  ConnectorInstanceEntity,
  IntegrationFlowEntity,
  IntegrationExecutionEntity,
  DataMappingEntity,
  TransformationEntity,
  ConnectorHealthEntity,
  SyncScheduleEntity,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';
import { RealtimeAnalyticsEngineModule } from '../realtime-analytics-engine/realtime-analytics-engine.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ConnectorEntity,
      ConnectorInstanceEntity,
      IntegrationFlowEntity,
      IntegrationExecutionEntity,
      DataMappingEntity,
      TransformationEntity,
      ConnectorHealthEntity,
      SyncScheduleEntity,
      Organization,
      User,
    ]),
    EventEmitterModule,
    BullModule.registerQueue(
      { name: 'integration-execution' },
      { name: 'integration-sync' },
      { name: 'integration-health' },
      { name: 'integration-transformation' },
    ),
    RealtimeAnalyticsEngineModule,
    WorkflowEngineModule,
  ],
  controllers: [IntegrationHubController],
  providers: [IntegrationHubService],
  exports: [IntegrationHubService],
})
export class IntegrationHubModule {}