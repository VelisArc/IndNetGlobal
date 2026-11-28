import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ErpIntegration } from './entities/erp-integration.entity';
import { ErpConnection } from './entities/erp-connection.entity';
import { ErpSyncJob } from './entities/erp-sync-job.entity';
import { ErpMapping } from './entities/erp-mapping.entity';
import { ErpWebhook } from './entities/erp-webhook.entity';
import { ErpIntegrationsService } from './services/erp-integrations.service';
import { ErpConnectorService } from './services/erp-connector.service';
import { ErpSyncService } from './services/erp-sync.service';
import { ErpMappingService } from './services/erp-mapping.service';
import { ErpWebhookService } from './services/erp-webhook.service';
import { ErpIntegrationsController } from './controllers/erp-integrations.controller';
import { CatalogModule } from '../catalog/catalog.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { FinancialModule } from '../financial/financial.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { AdvancedWorkflowModule } from '../advanced-workflow/advanced-workflow.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ErpIntegration,
      ErpConnection,
      ErpSyncJob,
      ErpMapping,
      ErpWebhook,
    ]),
    CatalogModule,
    ProcurementModule,
    InventoryModule,
    FinancialModule,
    IamModule,
    NotificationsModule,
    AuditModule,
    AdvancedWorkflowModule,
  ],
  controllers: [ErpIntegrationsController],
  providers: [
    ErpIntegrationsService,
    ErpConnectorService,
    ErpSyncService,
    ErpMappingService,
    ErpWebhookService,
  ],
  exports: [
    ErpIntegrationsService,
    ErpConnectorService,
    ErpSyncService,
    ErpMappingService,
    ErpWebhookService,
  ],
})
export class ErpIntegrationsModule {}