import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { IntegrationHubAdvancedService } from './integration-hub-advanced.service';
import { IntegrationHubAdvancedController } from './integration-hub-advanced.controller';
import { ConnectorRegistryService } from './services/connector-registry.service';
import { ConnectionManagerService } from './services/connection-manager.service';
import { DataTransformationService } from './services/data-transformation.service';
import { SyncOrchestrationService } from './services/sync-orchestration.service';
import { WebhookManagerService } from './services/webhook-manager.service';
import { RateLimitService } from './services/rate-limit.service';
import { ConnectorHealthService } from './services/connector-health.service';
import { IntegrationMarketplaceService } from './services/integration-marketplace.service';
import { ConnectorExecutorProcessor } from './processors/connector-executor.processor';
import { SyncJobProcessor } from './processors/sync-job.processor';
import { WebhookProcessor } from './processors/webhook.processor';
import { Integration } from './entities/integration.entity';
import { Connector } from './entities/connector.entity';
import { Connection } from './entities/connection.entity';
import { SyncJob } from './entities/sync-job.entity';
import { SyncLog } from './entities/sync-log.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { DataMapping } from './entities/data-mapping.entity';
import { TransformationTemplate } from './entities/transformation-template.entity';
import { MarketplaceListing } from './entities/marketplace-listing.entity';
import { ConnectorReview } from './entities/connector-review.entity';
import { IntegrationTemplate } from './entities/integration-template.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Integration,
      Connector,
      Connection,
      SyncJob,
      SyncLog,
      WebhookEndpoint,
      WebhookDelivery,
      DataMapping,
      TransformationTemplate,
      MarketplaceListing,
      ConnectorReview,
      IntegrationTemplate,
    ]),
    BullModule.registerQueue(
      { name: 'connector-execution' },
      { name: 'sync-jobs' },
      { name: 'webhook-delivery' },
      { name: 'health-checks' },
      { name: 'data-transformation' },
      { name: 'marketplace-sync' },
    ),
  ],
  providers: [
    IntegrationHubAdvancedService,
    ConnectorRegistryService,
    ConnectionManagerService,
    DataTransformationService,
    SyncOrchestrationService,
    WebhookManagerService,
    RateLimitService,
    ConnectorHealthService,
    IntegrationMarketplaceService,
    ConnectorExecutorProcessor,
    SyncJobProcessor,
    WebhookProcessor,
  ],
  controllers: [IntegrationHubAdvancedController],
  exports: [
    IntegrationHubAdvancedService,
    ConnectorRegistryService,
    ConnectionManagerService,
    DataTransformationService,
    SyncOrchestrationService,
    WebhookManagerService,
    RateLimitService,
    ConnectorHealthService,
    IntegrationMarketplaceService,
  ],
})
export class IntegrationHubAdvancedModule {}