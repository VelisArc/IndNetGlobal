import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IntegrationService } from './integration.service';
import { IntegrationController } from './integration.controller';
import { ConnectorService } from './services/connector.service';
import { WebhookService } from './services/webhook.service';
import { ApiGatewayService } from './services/api-gateway.service';
import { TransformationService } from './services/transformation.service';
import { CredentialService } from './services/credential.service';
import { SyncService } from './services/sync.service';
import { IntegrationEntity } from './entities/integration.entity';
import { ConnectorEntity } from './entities/connector.entity';
import { WebhookEntity } from './entities/webhook.entity';
import { WebhookEventEntity } from './entities/webhook-event.entity';
import { ApiEndpointEntity } from './entities/api-endpoint.entity';
import { TransformationEntity } from './entities/transformation.entity';
import { CredentialEntity } from './entities/credential.entity';
import { SyncJobEntity } from './entities/sync-job.entity';
import { IntegrationLogEntity } from './entities/integration-log.entity';
import { AutomationModule } from '../automation/automation.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IntegrationEntity,
      ConnectorEntity,
      WebhookEntity,
      WebhookEventEntity,
      ApiEndpointEntity,
      TransformationEntity,
      CredentialEntity,
      SyncJobEntity,
      IntegrationLogEntity,
    ]),
    AutomationModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [IntegrationController],
  providers: [
    IntegrationService,
    ConnectorService,
    WebhookService,
    ApiGatewayService,
    TransformationService,
    CredentialService,
    SyncService,
  ],
  exports: [
    IntegrationService,
    ConnectorService,
    WebhookService,
    ApiGatewayService,
    TransformationService,
    CredentialService,
    SyncService,
  ],
})
export class IntegrationModule {}