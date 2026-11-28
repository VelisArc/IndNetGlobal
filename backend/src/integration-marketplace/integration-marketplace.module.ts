import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  Connector,
  ConnectorVersion,
  ConnectorInstallation,
  InstallationSyncLog,
  InstallationMetrics,
  ConnectorReview,
  MarketplaceCategory,
  ConnectorTemplate,
  IntegrationFlow,
  IntegrationFlowExecution,
} from './entities/integration-marketplace.entity';
import { IntegrationMarketplaceService } from './services/integration-marketplace.service';
import { IntegrationMarketplaceController } from './integration-marketplace.controller';
import { Organization } from '../iam/entities/organization.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Connector,
      ConnectorVersion,
      ConnectorInstallation,
      InstallationSyncLog,
      InstallationMetrics,
      ConnectorReview,
      MarketplaceCategory,
      ConnectorTemplate,
      IntegrationFlow,
      IntegrationFlowExecution,
      Organization,
    ]),
    EventEmitterModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [IntegrationMarketplaceController],
  providers: [IntegrationMarketplaceService],
  exports: [IntegrationMarketplaceService],
})
export class IntegrationMarketplaceModule {}