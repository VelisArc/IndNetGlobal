import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { IamModule } from './iam/iam.module';
import { AuditModule } from './audit/audit.module';
import { CatalogModule } from './catalog/catalog.module';
import { PublicProfileModule } from './public-profile/public-profile.module';
import { ProcurementModule } from './procurement/procurement.module';
import { ChatModule } from './chat/chat.module';
import { GeoModule } from './geo/geo.module';
import { InventoryModule } from './inventory/inventory.module';
import { PaymentModule } from './payment/payment.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { DocumentModule } from './document/document.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { RealtimeModule } from './realtime/realtime.module';
import { ShipmentModule } from './shipment/shipment.module';
import { SearchModule } from './search/search.module';
import { MetricsModule } from './observability/metrics.module';
import { MetricsInterceptor } from './observability/metrics.interceptor';
import { AdminModule } from './admin/admin.module';
import { AssistantModule } from './assistant/assistant.module';
import { AiAssistantModule } from './ai-assistant/ai-assistant.module';
import { AutomationModule } from './automation/automation.module';
import { IntegrationModule } from './integration/integration.module';
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './subscription/entities/subscription.entity';
import { AppController } from './app.controller';
import { HealthController } from './health.controller';
import { AppService } from './app.service';
import {
  databaseConfig,
  normalizeEntityIndexMetadata,
  normalizeEntityColumnTypesForSqlite,
} from './config/database.config';
import { SeederService } from './shared/seeder.service';
import { SchemaBootstrapService } from './shared/schema-bootstrap.service';
import { appConfig } from './config/app.config';
import { ClientThrottlerGuard } from './guards/client-throttler.guard';
import { MaintenanceGuard } from './middleware/maintenance.guard';
import { FeedbackModule } from './feedback/feedback.module';
import { ApiKeysModule } from './auth/api-keys.module';
import { PlatformFlagsModule } from './platform-flags/platform-flags.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { ActivityModule } from './activity/activity.module';
import { ActivityInterceptor } from './activity/activity.interceptor';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { MarketplacePublicModule } from './marketplace/marketplace-public.module';
import { DisputeModule } from './dispute/dispute.module';
import { OperationsModule } from './operations/operations.module';
import { StockControlModule } from './stock-control/stock-control.module';
import { InboundModule } from './inbound/inbound.module';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';
import { CacheModule } from './cache/cache.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { EncryptionModule } from './utils/encryption.module';

// New Ecosystem Expansion Modules
import { AiMlModule } from './ai-ml/ai-ml.module';
import { AdvancedAnalyticsModule } from './advanced-analytics/advanced-analytics.module';
import { SrmModule } from './srm/srm.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { IDPModule } from './idp/idp.module';
import { ESGModule } from './esg/esg.module';
import { GeoCommerceModule } from './geo-commerce/geo-commerce.module';
import { FinancialModule } from './financial/financial.module';
import { CrmModule } from './crm/crm.module';
import { QualityModule } from './quality/quality.module';
import { DemandPlanningModule } from './demand-planning/demand-planning.module';
import { WmsModule } from './wms/wms.module';
import { ContractManagementModule } from './contract-management/contract-management.module';
import { BusinessIntelligenceModule } from './business-intelligence/business-intelligence.module';
import { ProjectManagementModule } from './project-management/project-management.module';
import { SupplierPortalModule } from './supplier-portal/supplier-portal.module';
import { ComplianceRiskModule } from './compliance-risk/compliance-risk.module';
import { KnowledgeManagementModule } from './knowledge-management/knowledge-management.module';
import { AdvancedWorkflowModule } from './advanced-workflow/advanced-workflow.module';
import { MultiTenantWhiteLabelModule } from './multi-tenant-white-label/multi-tenant-white-label.module';
import { ManufacturingModule } from './manufacturing/manufacturing.module';
import { TransportationModule } from './transportation/transportation.module';
import { WarehouseAdvancedModule } from './warehouse-advanced/warehouse-advanced.module';
import { ContractLifecycleModule } from './contract-lifecycle/contract-lifecycle.module';
import { SpendAnalysisModule } from './spend-analysis/spend-analysis.module';
import { RiskManagementModule } from './risk-management/risk-management.module';
import { ReturnsRmaModule } from './returns-rma/returns-rma.module';
import { MasterDataModule } from './master-data/master-data.module';
import { DigitalTwinModule } from './digital-twin/digital-twin.module';
import { IoTIntegrationModule } from './iot-integration/iot-integration.module';
import { TradeComplianceModule } from './trade-compliance/trade-compliance.module';
import { MultiTierVisibilityModule } from './multi-tier-visibility/multi-tier-visibility.module';
import { AdvancedCpqModule } from './advanced-cpq/advanced-cpq.module';
import { FieldServiceModule } from './field-service/field-service.module';
import { WorkflowOrchestrationModule } from './workflow-orchestration/workflow-orchestration.module';
import { NotificationHubModule } from './notification-hub/notification-hub.module';
import { FleetManagementModule } from './fleet-management/fleet-management.module';
import { ApiMarketplaceModule } from './api-marketplace/api-marketplace.module';
import { ApiManagementModule } from './api-management/api-management.module';
import { EventStreamingModule } from './event-streaming/event-streaming.module';
import { StreamingAnalyticsModule } from './streaming-analytics/streaming-analytics.module';
import { ProcessMiningModule } from './process-mining/process-mining.module';
import { MultiTenancyModule } from './multi-tenancy/multi-tenancy.module';
import { LocalizationModule } from './localization/localization.module';
import { FinopsModule } from './finops/finops.module';
import { DeveloperPlatformModule } from './developer-platform/developer-platform.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { CollaborationModule } from './collaboration/collaboration.module';
import { GraphQLGatewayModule } from './graphql-gateway/graphql-gateway.module';

// Major New Ecosystem Expansion Modules
import { I18nModule } from './i18n/i18n.module';
import { PwaModule } from './pwa/pwa.module';
import { AiAgentsModule } from './ai-agents/ai-agents.module';
import { BlockchainTraceabilityModule } from './blockchain-traceability/blockchain-traceability.module';
import { CollaborativeEditingModule } from './collaborative-editing/collaborative-editing.module';
import { PredictiveMaintenanceModule } from './predictive-maintenance/predictive-maintenance.module';
import { CarbonCreditsModule } from './carbon-credits/carbon-credits.module';
import { SupplierDiversityModule } from './supplier-diversity/supplier-diversity.module';

// Latest Ecosystem Expansion Modules (2026-11-27)
import { AiGovernanceModule } from './ai-governance/ai-governance.module';
import { SupplyChainFinanceModule } from './supply-chain-finance/supply-chain-finance.module';
import { IndustryVerticalsModule } from './industry-verticals/industry-verticals.module';
import { ZeroTrustSecurityModule } from './zero-trust-security/zero-trust-security.module';
import { IntegrationMarketplaceModule } from './integration-marketplace/integration-marketplace.module';
import { AdvancedSearchModule } from './advanced-search/advanced-search.module';
import { DataGovernanceModule } from './data-governance/data-governance.module';
import { ErpIntegrationsModule } from './erp-integrations/erp-integrations.module';
import { MlPipelineModule } from './ml-pipeline/ml-pipeline.module';
import { MultiRegionModule } from './multi-region/multi-region.module';
import { QualityManagementModule } from './quality-management/quality-management.module';

// All feature modules have registered their entities by this point. Normalize
// their PostgreSQL column types before TypeORM builds the SQLite dev schema.
normalizeEntityIndexMetadata();
normalizeEntityColumnTypesForSqlite();

@Module({
  imports: [
    CacheModule,
    EncryptionModule,
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    TypeOrmModule.forRoot(databaseConfig),
    PlatformFlagsModule,
    ThrottlerModule.forRoot([
      {
        ttl: appConfig.rateLimitWindowMs,
        limit: appConfig.rateLimitMaxRequests,
      },
    ]),
    // Core Modules
    AuthModule,
    IamModule,
    AuditModule,
    // Business Modules
    CatalogModule,
    PublicProfileModule,
    ProcurementModule,
    MarketplaceModule,
    DisputeModule,
    OperationsModule,
    StockControlModule,
    InboundModule,
    ChatModule,
    GeoModule,
    InventoryModule,
    PaymentModule,
    NotificationsModule,
    AnalyticsModule,
    DocumentModule,
    SubscriptionModule,
    // Infrastructure Modules
    RealtimeModule,
    ShipmentModule,
    SearchModule,
    MetricsModule,
    AdminModule,
    AssistantModule,
    AiAssistantModule,
    AutomationModule,
    FeedbackModule,
    ApiKeysModule,
    MaintenanceModule,
    ActivityModule,
    // New Ecosystem Expansion Modules
    AiMlModule,
    AdvancedAnalyticsModule,
    SrmModule,
    WebhooksModule,
    IDPModule,
    ESGModule,
    IntegrationModule,
    MarketplacePublicModule,
    GeoCommerceModule,
    FinancialModule,
    CrmModule,
    QualityModule,
    DemandPlanningModule,
    WmsModule,
    ContractManagementModule,
    BusinessIntelligenceModule,
    ProjectManagementModule,
    KnowledgeManagementModule,
    SupplierPortalModule,
    ComplianceRiskModule,
    AdvancedWorkflowModule,
    MultiTenantWhiteLabelModule,
    ManufacturingModule,
    TransportationModule,
    WarehouseAdvancedModule,
    ContractLifecycleModule,
    SpendAnalysisModule,
    RiskManagementModule,
    ReturnsRmaModule,
    MasterDataModule,
    DigitalTwinModule,
    IoTIntegrationModule,
    TradeComplianceModule,
    MultiTierVisibilityModule,
    AdvancedCpqModule,
    FieldServiceModule,
    WorkflowOrchestrationModule,
    NotificationHubModule,
    FleetManagementModule,
    ApiMarketplaceModule,
    ApiManagementModule,
    EventStreamingModule,
    StreamingAnalyticsModule,
    ProcessMiningModule,
    MultiTenancyModule,
    LocalizationModule,
    FinopsModule,
    DeveloperPlatformModule,
    // New Ecosystem Expansion - Core Infrastructure
    BlockchainModule,
    CollaborationModule,
    GraphQLGatewayModule,
    // Major New Ecosystem Expansion Modules
    I18nModule,
    PwaModule,
    AiAgentsModule,
    BlockchainTraceabilityModule,
    CollaborativeEditingModule,
    PredictiveMaintenanceModule,
    CarbonCreditsModule,
    SupplierDiversityModule,
    // Latest Ecosystem Expansion Modules (2026-11-27)
    AiGovernanceModule,
    SupplyChainFinanceModule,
    IndustryVerticalsModule,
    ZeroTrustSecurityModule,
    IntegrationMarketplaceModule,
    AdvancedSearchModule,
    DataGovernanceModule,
    ErpIntegrationsModule,
    MlPipelineModule,
    MultiRegionModule,
    QualityManagementModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    RuntimeReadinessService,
    AppService,
    SeederService,
    // Only one schema bootstrap may run: two independent OnApplicationBootstrap
    // services used to race on an empty database and both call synchronize().
    SchemaBootstrapService,
    // Maintenance first, so a paused platform answers 503 before throttling or
    // authentication work is done. Auth/admin/health/webhooks stay exempt.
    { provide: APP_GUARD, useClass: MaintenanceGuard },
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    // Metrics interceptor collects request counts, latency and error rates.
    // Registered here (not in MetricsModule) to avoid a double-registration
    // that would double-count every request.
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    // Every authenticated write is attributed to a named member, so owners and
    // admins can reconstruct who changed what without gaps in coverage.
    { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor },
  ],
})
export class AppModule {}
