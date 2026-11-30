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
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './subscription/entities/subscription.entity';
import { AppController } from './app.controller';
import { HealthController } from './health.controller';
import { AppService } from './app.service';
import { databaseConfig } from './config/database.config';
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
import { DisputeModule } from './dispute/dispute.module';
import { OperationsModule } from './operations/operations.module';
import { StockControlModule } from './stock-control/stock-control.module';
import { InboundModule } from './inbound/inbound.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { DomainEventsModule } from './events/domain-events.module';
import { QualityModule } from './quality/quality.module';
import { SourcingModule } from './sourcing/sourcing.module';
import { SpcModule } from './spc/spc.module';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';
import { ReturnManagementModule } from './return-management/return-management.module';

// Expansion cycle 2026-12-18 — workforce, customs and BOM ecosystems
import { WorkforceModule } from './workforce-management/workforce.module';
import { CustomsModule } from './customs-trade/customs.module';
import { BomModule } from './bill-of-materials/bom.module';

// New Expansion Modules
import { LLMOrchestrationModule } from './llm-orchestration/llm-orchestration.module';
import { GenerativeContractIntelligenceModule } from './generative-contract-intelligence/generative-contract-intelligence.module';
import { BusinessNetworkModule } from './business-network/business-network.module';
import { CircularEconomyModule } from './circular-economy/circular-economy.module';
import { AdvancedQualityModule } from './advanced-quality/advanced-quality.module';
import { DeveloperExperienceModule } from './developer-experience-platform/developer-experience.module';
import { PredictiveSupplyChainModule } from './predictive-supply-chain/predictive-supply-chain.module';

// Ecosystem Expansion - Core Business Modules
import { CrmModule } from './crm/crm.module';
import { CommissionModule } from './commission/commission.module';
import { LoyaltyModule } from './loyalty/loyalty.module';
import { FavoritesModule } from './favorites/favorites.module';
import { ContractsModule } from './contracts/contracts.module';
import { ClmModule } from './clm/clm.module';
import { ComplianceModule } from './compliance/compliance.module';
import { ComplianceAdvancedModule } from './compliance-advanced/compliance-advanced.module';
import { EinvoicingModule } from './e-invoicing/e-invoicing.module';
import { GdprModule } from './gdpr/gdpr.module';
import { DataGovernanceModule } from './data-governance/data-governance.module';
import { LeadScoringModule } from './lead-scoring/lead-scoring.module';
import { SupportModule } from './support/support.module';
import { KnowledgeBaseModule } from './knowledge-base/knowledge-base.module';
import { SlaModule } from './sla/sla.module';
import { CollaborationModule } from './collaboration/collaboration.module';
import { PortalModule } from './portal/portal.module';
import { ServiceModule } from './service/service.module';
import { RealtimeCollaborationModule } from './realtime-collaboration/realtime-collaboration.module';
import { PmModule } from './project-management/project-management.module';

// Ecosystem Expansion - Financial Modules
import { FinancialAnalyticsModule } from './financial-analytics/financial-analytics.module';
import { DepreciationModule } from './depreciation/depreciation.module';
import { BudgetsModule } from './budgets/budgets.module';
import { WalletModule } from './wallet/wallet.module';
import { CashFlowOptimizationModule } from './cash-flow-optimization/cash-flow-optimization.module';
import { CollectionsModule } from './ar-collections/collections.module';
import { TradeFinanceModule } from './trade-finance/trade-finance.module';
import { PromotionsModule } from './promotions/promotions.module';
import { ReviewsModule } from './reviews/reviews.module';

// Ecosystem Expansion - Operations & Supply Chain
import { AutoReplenishmentModule } from './auto-replenishment/module';
import { ForecastingModule } from './forecasting/forecasting.module';
import { TransportModule } from './transport/transport.module';
import { SupplierDevelopmentModule } from './supplier-development/supplier-development.module';
import { WarrantyModule } from './warranty/warranty.module';
import { ProductionModule } from './production/production.module';
import { EscrowModule } from './escrow/escrow.module';
import { PoChangeOrderModule } from './po-change-order/po-change-order.module';
import { UnitsModule } from './units/units.module';

// Ecosystem Expansion - AI & Intelligence
import { AiModule } from './ai/ai.module';
import { AiIntelligenceModule } from './ai-intelligence/ai-intelligence.module';
import { AdvancedAnalyticsModule } from './advanced-analytics/advanced-analytics.module';
import { AnalyticsReportsModule } from './analytics-reports/analytics-reports.module';
import { PlmModule } from './plm/plm.module';
import { SupplyChainIntelligenceModule } from './supply-chain-intelligence/supply-chain-intelligence.module';
import { SustainabilityModule } from './sustainability/sustainability.module';
import { ProvenanceModule } from './provenance/provenance.module';
import { SupplierIntelligenceModule } from './supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from './spend-analytics/spend-analytics.module';
import { IntelligentDocumentProcessingModule } from './intelligent-document-processing/intelligent-document-processing.module';
import { PredictiveMaintenanceModule } from './predictive-maintenance/predictive-maintenance.module';
import { AdvancedReportingModule } from './advanced-reporting/advanced-reporting.module';

// New AI Agent Orchestration & Content Generation
import { AiAgentOrchestrationModule } from './ai-agent-orchestration/ai-agent-orchestration.module';
import { AiContentGenerationModule } from './ai-content-generation/ai-content-generation.module';

// Ecosystem Expansion - Automation & Integration
import { AutomationModule } from './automation/automation.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { ApiGatewayModule } from './api-gateway/api-gateway.module';
import { ApiManagementModule } from './api-management/api-management.module';
import { MessagingModule } from './messaging/messaging.module';
import { PushNotificationsModule } from './push-notifications/module';

// New Advanced Platform Modules
import { AdvancedAnalyticsPlatformModule } from './advanced-analytics-platform/advanced-analytics-platform.module';
import { AdvancedClmModule } from './advanced-clm/advanced-clm.module';
import { AdvancedDocumentIntelligenceModule } from './advanced-document-intelligence/advanced-document-intelligence.module';
import { IntegrationHubModule } from './integration-hub/integration-hub.module';

// Ecosystem Expansion - Admin & Platform
import { EntitlementsModule } from './entitlements/entitlements.module';
import { AdvancedNotificationsModule } from './notification-advanced/notification-advanced.module';
import { HealthMonitorModule } from './health-monitor/health-monitor.module';

// Ecosystem Expansion - Data & Export
import { DataExportModule } from './data-export/data-export.module';

// Ecosystem Expansion - Trace & Error
import { TraceErrorsModule } from './trace-errors/module';

// Ecosystem Expansion - Backup & Recovery
import { BackupRecoveryModule } from './backup-recovery/module';

// Ecosystem Expansion - White Label
import { WhitelabelModule } from './whitelabel/whitelabel.module';

// Ecosystem Expansion - Ethics & Sourcing
import { EthicalSourcingModule } from './ethical-sourcing/ethical-sourcing.module';
import { FraudDetectionModule } from './fraud-detection/fraud-detection.module';

// Ecosystem Expansion - Category Management
import { CategoryManagementModule } from './category-management/category-management.module';
import { ItsmModule } from './itsm/itsm.module';
import { BarcodeModule } from './barcode/barcode.module';
import { AssetModule } from './asset/asset.module';
import { AssetsModule } from './assets/assets.module';
import { AuctionModule } from './auction/auction.module';
import { BankReconciliationModule } from './bank-reconciliation/bank-reconciliation.module';
import { BlockchainProvenanceModule } from './blockchain-provenance/blockchain-provenance.module';
import { BusinessIntelligenceModule } from './business-intelligence/business-intelligence.module';
import { CalendarModule } from './calendar/calendar.module';
import { DeveloperPlatformModule } from './developer-platform/developer-platform.module';
import { DeveloperPortalModule } from './developer-portal/developer-portal.module';
import { DigitalAssetsModule } from './digital-assets/digital-assets.module';
import { DocumentIntelligenceModule } from './document-intelligence/document-intelligence.module';
import { ExpensesModule } from './expenses/expenses.module';
import { FeatureExperimentsModule } from './feature-experiments/feature-experiments.module';
import { FieldServiceModule } from './field-service/field-service.module';
import { FinancialManagementModule } from './financial-management/financial-management.module';
import { FreightModule } from './freight/freight.module';
import { FxManagementModule } from './fx-management/fx-management.module';
import { GenerativeAiModule } from './generative-ai/generative-ai.module';
import { GeoCommerceModule } from './geo-commerce/geo-commerce.module';
import { GroupBuyingModule } from './group-buying/group-buying.module';
import { IntegrationConnectorsModule } from './integration-connectors/integration-connectors.module';
import { IntegrationHubModule } from './integration-hub/integration-hub.module';
import { IotEdgeModule } from './iot-edge/iot-edge.module';
import { MarketplaceAdvancedModule } from './marketplace-advanced/marketplace-advanced.module';
import { MarketplaceNetworkModule } from './marketplace-network/marketplace-network.module';
import { MesModule } from './mes/mes.module';
import { MlAnalyticsModule } from './ml-analytics/ml-analytics.module';
import { MobileApiModule } from './mobile-api/mobile-api.module';
import { OidcModule } from './oidc/oidc.module';
import { ProcurementIntelligenceModule } from './procurement-intelligence/procurement-intelligence.module';
import { PricingModule } from './pricing/pricing.module';
import { PublicMarketplaceModule } from './public-marketplace/public-marketplace.module';
import { PushNotificationModule } from './push-notification/push-notification.module';
import { RiskModule } from './risk/risk.module';
import { SecurityCenterModule } from './security-center/security-center.module';
import { SsoSamlModule } from './sso-saml/sso-saml.module';
import { StorageModule } from './storage/storage.module';
import { StripeConnectModule } from './stripe-connect/stripe-connect.module';
import { VectorSearchModule } from './vector-search/vector-search.module';
import { WorkflowEngineModule } from './workflow-engine/workflow-engine.module';
import { ZeroTrustSecurityModule } from './zero-trust-security/zero-trust-security.module';
import { CostAllocationModule } from './cost-allocation/cost-allocation.module';

@Module({
  imports: [
    ReturnManagementModule,
    // Expansion cycle 2026-12-18
    WorkforceModule,
    CustomsModule,
    BomModule,
    // New Expansion Modules
    LLMOrchestrationModule,
    GenerativeContractIntelligenceModule,
    BusinessNetworkModule,
    CircularEconomyModule,
    AdvancedQualityModule,
    DeveloperExperienceModule,
    PredictiveSupplyChainModule,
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
    // New modules
    RealtimeModule,
    ShipmentModule,
    SearchModule,
    MetricsModule,
    AdminModule,
    AssistantModule,
    FeedbackModule,
    ApiKeysModule,
    MaintenanceModule,
    ActivityModule,
    WebhooksModule,
    DomainEventsModule,
    QualityModule,
    SourcingModule,
    SpcModule,
    // Ecosystem Expansion - Core Business Modules
    CrmModule,
    CommissionModule,
    LoyaltyModule,
    FavoritesModule,
    ContractsModule,
    ClmModule,
    ComplianceModule,
    ComplianceAdvancedModule,
    EinvoicingModule,
    GdprModule,
    DataGovernanceModule,
    LeadScoringModule,
    SupportModule,
    KnowledgeBaseModule,
    SlaModule,
    CollaborationModule,
    PortalModule,
    ServiceModule,
    RealtimeCollaborationModule,
    PmModule,
    // Ecosystem Expansion - Financial Modules
    FinancialAnalyticsModule,
    DepreciationModule,
    BudgetsModule,
    WalletModule,
    CashFlowOptimizationModule,
    CollectionsModule,
    TradeFinanceModule,
    PromotionsModule,
    ReviewsModule,
    // Ecosystem Expansion - Operations & Supply Chain
    AutoReplenishmentModule,
    ForecastingModule,
    TransportModule,
    SupplierDevelopmentModule,
    WarrantyModule,
    ProductionModule,
    EscrowModule,
    PoChangeOrderModule,
    UnitsModule,
    // Ecosystem Expansion - AI & Intelligence
    AiModule,
    AiIntelligenceModule,
    AdvancedAnalyticsModule,
    AnalyticsReportsModule,
    PlmModule,
    SupplyChainIntelligenceModule,
    SustainabilityModule,
    ProvenanceModule,
    SupplierIntelligenceModule,
    SpendAnalyticsModule,
    IntelligentDocumentProcessingModule,
    PredictiveMaintenanceModule,
    AdvancedReportingModule,
    // New AI Agent Orchestration & Content Generation
    AiAgentOrchestrationModule,
    AiContentGenerationModule,
    // Ecosystem Expansion - Automation & Integration
    AutomationModule,
    IntegrationsModule,
    ApiGatewayModule,
    ApiManagementModule,
    MessagingModule,
    PushNotificationsModule,
    // New Advanced Platform Modules
    AdvancedAnalyticsPlatformModule,
    AdvancedClmModule,
    AdvancedDocumentIntelligenceModule,
    IntegrationHubModule,
    // Ecosystem Expansion - Admin & Platform
    EntitlementsModule,
    AdvancedNotificationsModule,
    HealthMonitorModule,
    // Ecosystem Expansion - Data & Export
    DataExportModule,
    // Ecosystem Expansion - Trace & Error
    TraceErrorsModule,
    // Ecosystem Expansion - Backup & Recovery
    BackupRecoveryModule,
    // Ecosystem Expansion - White Label
    WhitelabelModule,
    // Ecosystem Expansion - Ethics & Sourcing
    EthicalSourcingModule,
    FraudDetectionModule,
    // Ecosystem Expansion - Category Management
    CategoryManagementModule,
    ItsmModule,
    BarcodeModule,
    AssetModule,
    AssetsModule,
    AuctionModule,
    BankReconciliationModule,
    BlockchainProvenanceModule,
    BusinessIntelligenceModule,
    CalendarModule,
    DeveloperPlatformModule,
    DeveloperPortalModule,
    DigitalAssetsModule,
    DocumentIntelligenceModule,
    ExpensesModule,
    FeatureExperimentsModule,
    FieldServiceModule,
    FinancialManagementModule,
    FreightModule,
    FxManagementModule,
    GenerativeAiModule,
    GeoCommerceModule,
    GroupBuyingModule,
    IntegrationConnectorsModule,
    IntegrationHubModule,
    IotEdgeModule,
    MarketplaceAdvancedModule,
    MarketplaceNetworkModule,
    MesModule,
    MlAnalyticsModule,
    MobileApiModule,
    OidcModule,
    ProcurementIntelligenceModule,
    PricingModule,
    PublicMarketplaceModule,
    PushNotificationModule,
    RiskModule,
    SecurityCenterModule,
    SsoSamlModule,
    StorageModule,
    StripeConnectModule,
    VectorSearchModule,
    WorkflowEngineModule,
    ZeroTrustSecurityModule,
    CostAllocationModule,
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