import { Logger, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { reconcileSchema } from './database/schema-reconciler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { IamModule } from './iam/iam.module';
import { AuditModule } from './audit/audit.module';
import { IdempotencyModule } from './idempotency/idempotency.module';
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
// Expansion cycle 2026-12-02 - Export control & sanctions compliance regime
import { TradeComplianceModule } from './trade-compliance/trade-compliance.module';
// Expansion cycle 2026-12-02 - MRP planning engine
import { MrpModule } from './mrp/mrp.module';
// Expansion cycle 2027-01-07 - Intelligence Hub: Cross-module AI orchestration, insights, decisions, briefings, scenarios, anomalies
import { IntelligenceHubModule } from './intelligence-hub/intelligence-hub.module';
import { PredictiveIntelligenceModule } from './predictive-intelligence/predictive-intelligence.module';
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
import { OperationsCommandCenterModule } from './operations-command-center/operations-command-center.module';
import { StockControlModule } from './stock-control/stock-control.module';
import { InboundModule } from './inbound/inbound.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { GraphQLModule } from './graphql/graphql.module';
import { DomainEventsModule } from './events/domain-events.module';
import { QualityModule } from './quality/quality.module';
import { SourcingModule } from './sourcing/sourcing.module';
import { SpcModule } from './spc/spc.module';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';
import { ReturnManagementModule } from './return-management/return-management.module';
import { PrmModule } from './prm/prm.module';
import { AtpModule } from './atp/atp.module';

// Advanced IAM Module - Permission Templates, Access Requests, JIT Access, Session Analytics
import { AdvancedIamModule } from './advanced-iam/advanced-iam.module';

// Expansion cycle 2026-12-18 Ã¢â‚¬â€ workforce, customs and BOM ecosystems
import { TreasuryPaymentFactoryModule } from './treasury-payment-factory/treasury-payment-factory.module';
import { WorkforceModule } from './workforce-management/workforce.module';
import { CustomsModule } from './customs-trade/customs.module';
import { BomModule } from './bill-of-materials/bom.module';
import { TrainingModule } from './training/training.module';
import { LeaseModule } from './lease-accounting/lease.module';
import { IndirectTaxModule } from './indirect-tax/indirect-tax.module';
import { CashPoolingModule } from './cash-pooling/cash-pooling.module';
import { FxHedgingModule } from './fx-hedging/fx-hedging.module';
import { BankPaymentHubModule } from './bank-payment-hub/bank-payment-hub.module';

// Expansion cycle 2026-12-19 Ã¢â‚¬â€ talent acquisition, labs, IP portfolio
import { RecruitingModule } from './recruiting/recruiting.module';
import { LimsModule } from './lims/lims.module';

// New Expansion Modules
import { AdvancedQualityModule } from './advanced-quality/advanced-quality.module';
import { QualityControlPlanModule } from './quality/quality-control-plan/quality-control-plan.module';
import { MLFeatureStoreModule } from './ml-feature-store/ml-feature-store.module';
import { CpqModule } from './cpq/cpq.module';

// Ecosystem Expansion - Core Business Modules
import { CrmModule } from './crm/crm.module';
import { CommissionModule } from './commission/commission.module';
import { FavoritesModule } from './favorites/favorites.module';
import { ContractsModule } from './contracts/contracts.module';
import { ContractRenewalModule } from './contract-renewal/contract-renewal.module';
import { ClmModule } from './clm/clm.module';
import { AdvancedComplianceModule } from './compliance-advanced/compliance-advanced.module';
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
import { RealtimeCollaborationEngineModule } from './realtime-collaboration-engine/realtime-collaboration-engine.module';
import { PmModule } from './project-management/project-management.module';

// Ecosystem Expansion - Financial Modules
import { FinancialAnalyticsModule } from './financial-analytics/financial-analytics.module';
import { DepreciationModule } from './depreciation/depreciation.module';
import { BudgetsModule } from './budgets/budgets.module';
import { WalletModule } from './wallet/wallet.module';
import { TreasuryCashManagementModule } from './treasury-cash-management/treasury-cash-management.module';
// Expansion cycle 2027-12-07 - Digital Product Passport (ESPR)
import { DigitalProductPassportModule } from './digital-product-passport/digital-product-passport.module';
// Expansion cycle 2027-12-07 - Conflict Mineral & Due Diligence (EU Conflict Minerals Regulation)
import { ConflictMineralDueDiligenceModule } from './conflict-mineral-due-diligence/conflict-mineral-due-diligence.module';
// Expansion cycle 2027-12-07 - Carbon Border Adjustment Mechanism (CBAM)
import { CbamModule } from './cbam/cbam.module';
// Expansion cycle 2027-12-07 - Working Capital & Reverse Factoring
import { WorkingCapitalModule } from './working-capital/working-capital.module';
// Expansion cycle 2027-12-07 - Post-Quantum Cryptography
import { PostQuantumCryptoModule } from './post-quantum-crypto/post-quantum-crypto.module';
// Expansion cycle 2027-12-07 - CBAM Compliance (EU Carbon Border Adjustment Mechanism)
import { CbamComplianceModule } from './cbam-compliance/cbam-compliance.module';
// Expansion cycle 2027-12-07 - Skills Intelligence & Internal Talent Marketplace
import { SkillsIntelligenceModule } from './skills-intelligence/skills-intelligence.module';
// Expansion cycle 2027-12-07 - Nature & Biodiversity Risk (TNFD LEAP)
import { NatureBiodiversityRiskModule } from './nature-biodiversity-risk/nature-biodiversity-risk.module';
import { CashFlowOptimizationModule } from './cash-flow-optimization/cash-flow-optimization.module';
import { CollectionsModule } from './ar-collections/collections.module';
// Expansion cycle 2026-12-01 ï¿½ yard & dock, freight claims, permit-to-work,
// FTZ/drawback, supplier corrective action, packaging compliance
import { YardDockModule } from './yard-dock/yard-dock.module';
import { FreightClaimsModule } from './freight-claims/freight-claims.module';
import { IndustrialHygieneModule } from './industrial-hygiene/industrial-hygiene.module';
import { PermitToWorkModule } from './permit-to-work/permit-to-work.module';
import { FtzDrawbackModule } from './ftz-drawback/ftz-drawback.module';
import { SupplierCorrectiveActionModule } from './supplier-corrective-action/supplier-corrective-action.module';
import { PackagingComplianceModule } from './packaging-compliance/packaging-compliance.module';
import { KittingModule } from './kitting/kitting.module';
import { RetentionModule } from './records-retention/retention.module';
// Expansion cycle ï¿½ credit control, marketing automation, lot genealogy, usage billing
import { CreditManagementModule } from './credit-management/credit.module';
import { PcardModule } from './pcard/pcard.module';
import { IntercompanyBillingModule } from './intercompany-billing/ic.module';
import { PunchoutModule } from './punchout/punchout.module';
import { ConsolidationModule } from './consolidation/consolidation.module';
import { TransferPricingModule } from './transfer-pricing/transfer-pricing.module';
import { JointVentureModule } from './joint-venture/joint-venture.module';
import { JobCostingModule } from './job-costing/job-costing.module';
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
import { CrossModuleIntelligenceModule } from './cross-module-intelligence/cross-module-intelligence.module';
import { SupplyChainScenarioPlannerModule } from './supply-chain-scenario-planner/supply-chain-scenario-planner.module';
import { AdvancedAnalyticsModule } from './advanced-analytics/advanced-analytics.module';
import { AnalyticsReportsModule } from './analytics-reports/analytics-reports.module';
import { PlmModule } from './plm/plm.module';
import { SupplyChainIntelligenceModule } from './supply-chain-intelligence/supply-chain-intelligence.module';
import { SustainabilityModule } from './sustainability/sustainability.module';
import { WaterStewardshipModule } from './water-stewardship/water-stewardship.module';
import { BiodiversityImpactModule } from './biodiversity-impact/biodiversity-impact.module';
import { NatureRiskModule } from './nature-risk/nature-risk.module';
import { ProductCarbonFootprintModule } from './product-carbon-footprint/product-carbon-footprint.module';
import { ChangeManagementModule } from './change-management/change-management.module';
import { StatusPageModule } from './status-page/status-page.module';
import { ProvenanceModule } from './provenance/provenance.module';
import { SupplierIntelligenceModule } from './supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from './spend-analytics/spend-analytics.module';
import { IntelligentDocumentProcessingModule } from './intelligent-document-processing/intelligent-document-processing.module';
import { PredictiveMaintenanceModule } from './predictive-maintenance/predictive-maintenance.module';
import { PredictiveAnalyticsPlatformModule } from './predictive-analytics-platform/predictive-analytics-platform.module';
import { AdvancedReportingModule } from './advanced-reporting/advanced-reporting.module';

// New AI Agent Orchestration & Content Generation
import { AiAgentOrchestrationModule } from './ai-agent-orchestration/ai-agent-orchestration.module';

// AI Multi-Agent Orchestration Platform
import { AIAgentOrchestrationModule } from './ai-multi-agent-orchestration/ai-multi-agent-orchestration.module';

// Workflow Template Marketplace
import { WorkflowTemplateModule } from './workflow-engine/workflow-template.module';

// Integration Marketplace
import { IntegrationMarketplaceModule } from './integration-marketplace/integration-marketplace.module';

// Advanced Analytics Platform
import { AdvancedAnalyticsPlatformModule } from './advanced-analytics-platform/advanced-analytics-platform.module';

// AI Governance
import { AiGovernanceModule } from './ai-governance/ai-governance.module';

// Cycle 2026-11-30 ï¿½ AI procurement negotiation agent ecosystem
import { AiProcurementNegotiationModule } from './ai-procurement-negotiation/ai-procurement-negotiation.module';

// AI Model Registry ï¿½ Model lifecycle management, governance, monitoring
import { AiModelRegistryModule } from './ai-model-registry/ai-model-registry.module';

// Ecosystem Expansion - Automation & Integration
import { AutomationModule } from './automation/automation.module';
import { WorkflowEngineModule } from './workflow-engine/workflow-engine.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { ApiGatewayModule } from './api-gateway/api-gateway.module';
import { ApiManagementModule } from './api-management/api-management.module';
import { MessagingModule } from './messaging/messaging.module';
import { PushNotificationsModule } from './push-notifications/module';

// New Advanced Platform Modules
import { IntegrationHubModule } from './integration-hub/integration-hub.module';
import { IntegrationConnectorsModule } from './integration-connectors/module';

// Ecosystem Expansion - Admin & Platform
import { EntitlementsModule } from './entitlements/entitlements.module';
import { AdvancedNotificationsModule } from './notification-advanced/notification-advanced.module';
import { HealthMonitorModule } from './health-monitor/health-monitor.module';

// Ecosystem Expansion - Data & Export
import { DataExportModule } from './data-export/data-export.module';

// Ecosystem Expansion - Trace & Error
import { TraceErrorsModule } from './trace-errors/module';

// Ecosystem Expansion - Backup & Recovery
import { BackupRecoveryModule } from './backup-recovery/backup-recovery.module';

// Ecosystem Expansion - White Label
import { WhitelabelModule } from './whitelabel/whitelabel.module';

// Ecosystem Expansion - Ethics & Sourcing
import { EthicalSourcingModule } from './ethical-sourcing/ethical-sourcing.module';
import { FraudDetectionModule } from './fraud-detection/fraud-detection.module';

// Ecosystem Expansion - Category Management
import { CategoryManagementModule } from './category-management/category-management.module';
import { SupplyChainFinanceModule } from './supply-chain-finance/supply-chain-finance.module';
import { ProcurementPerformanceModule } from './procurement-performance/procurement-performance.module';

// Ecosystem Expansion - Ethics & Sourcing (continued)
import { ItsmModule } from './itsm/itsm.module';
import { BarcodeModule } from './barcode/barcode.module';
import { AssetModule } from './asset/asset.module';
import { AssetsModule } from './assets/assets.module';
import { TravelModule } from './travel-management/travel.module';
import { AuctionModule } from './auction/auction.module';
import { BankReconciliationModule } from './bank-reconciliation/bank-reconciliation.module';
import { CalendarModule } from './calendar/calendar.module';
import { DeveloperPortalModule } from './developer-portal/developer-portal.module';
import { DigitalAssetsModule } from './digital-assets/module';
import { ExpensesModule } from './expenses/expenses.module';
import { FeatureExperimentsModule } from './feature-experiments/feature-experiments.module';
import { FieldServiceModule } from './field-service/field-service.module';
import { FreightModule } from './freight/freight.module';
import { FxManagementModule } from './fx-management/fx-management.module';
import { GroupBuyingModule } from './group-buying/group-buying.module';
import { MarketplaceAdvancedModule } from './marketplace-advanced/marketplace-advanced.module';
import { MarketplaceNetworkModule } from './marketplace-network/marketplace-network.module';
import { MesModule } from './mes/mes.module';
import { MLAnalyticsModule } from './ml-analytics/ml-analytics.module';
import { OidcModule } from './oidc/oidc.module';
import { ProcurementIntelligenceModule } from './procurement-intelligence/procurement-intelligence.module';
import { PricingModule } from './pricing/pricing.module';
import { PushNotificationModule } from './push-notification/push-notification.module';
import { RiskModule } from './risk/risk.module';
import { SecurityCenterModule } from './security-center/security-center.module';
import { SsoSamlModule } from './sso-saml/sso-saml.module';
import { StorageModule } from './storage/storage.module';
import { StripeConnectModule } from './stripe-connect/stripe-connect.module';
import { ZeroTrustSecurityModule } from './zero-trust-security/zero-trust-security.module';
import { CostAllocationModule } from './cost-allocation/cost-allocation.module';
import { InsuranceManagementModule } from './insurance-management/insurance-management.module';
import { DataProtectionModule } from './data-protection/data-protection.module';
import { BlockchainTraceabilityModule } from './blockchain-traceability/blockchain-traceability.module';
import { CustomerSuccessModule } from './customer-success/customer-success.module';
import { CustomerDataPlatformModule } from './customer-data-platform/customer-data-platform.module';
import { ProductBundlesModule } from './product-bundles/product-bundles.module';
import { CommunicationHubModule } from './communication-hub/module';
import { ReturnsModule } from './returns/returns.module';
import { IncidentManagementModule } from './incident-management/incident-management.module';
import { DynamicDiscountingModule } from './dynamic-discounting/dynamic-discounting.module';
import { DataGovernancePlatformModule } from './data-governance-platform/data-governance-platform.module';

import { RealtimeAnalyticsEngineModule } from './realtime-analytics-engine/realtime-analytics-engine.module';
import { SecuritySiemModule } from './security-siem/security-siem.module';
import { WhiteLabelPlatformModule } from './white-label-platform/white-label-platform.module';
import { AdvancedContractIntelligenceModule } from './advanced-contract-intelligence/advanced-contract-intelligence.module';
import { AISupplierRiskIntelligenceModule } from './ai-supplier-risk-intelligence/ai-supplier-risk-intelligence.module';
import { SupplyChainDigitalTwinModule } from './supply-chain-digital-twin/supply-chain-digital-twin.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { LoyaltyModule } from './loyalty/loyalty.module';

// Cycle 2026-12-19 ï¿½ General Ledger, Recruitment, Performance & Vulnerability Management
import { GeneralLedgerModule } from './general-ledger/general-ledger.module';
import { RecruitmentModule } from './recruitment/recruitment.module';
import { PerformanceModule } from './performance/performance.module';
import { VulnerabilityModule } from './vulnerability/vulnerability.module';
import { EmployeeOnboardingModule } from './employee-onboarding/employee-onboarding.module';
import { CompensationModule } from './compensation-benefits/compensation.module';
import { EinvoicingModule } from './e-invoicing/e-invoicing.module';
import { TradeFinanceModule } from './trade-finance/trade-finance.module';
import { CircularEconomyModule } from './circular-economy/circular-economy.module';
import { GenerativeAiModule } from './generative-ai/generative-ai.module';
import { GenerativeContractIntelligenceModule } from './generative-contract-intelligence/generative-contract-intelligence.module';
import { LotTraceabilityModule } from './lot-traceability/lot-traceability.module';
import { UsageBillingModule } from './usage-billing/usage-billing.module';
import { SupplierLifecycleManagementModule } from './supplier-lifecycle-management/supplier-lifecycle-management.module';
import { CustomerPortalModule } from './customer-portal/customer-portal.module';
import { EsgModule } from './esg/esg.module';
import { EsignatureModule } from './esignature/esignature.module';
import { GstModule } from './gst/gst.module';
import { OrderCollaborationModule } from './order-collaboration/order-collaboration.module';
import { OrderManagementModule } from './order-management/order-management.module';
import { PimModule } from './product-information/pim.module';
import { RecallTraceabilityModule } from './recall-traceability/recall-traceability.module';
import { RequisitionModule } from './requisition/requisition.module';
import { ResilienceModule } from './resilience/resilience.module';
import { RevenueRecognitionModule } from './revenue-recognition/revenue-recognition.module';
import { SalesOperationsPlanningModule } from './sales-operations-planning/sales-operations-planning.module';
import { SalesOrderModule } from './sales-order/sales-order.module';
import { SupplierDiversityModule } from './supplier-diversity/supplier-diversity.module';
import { VmiModule } from './vendor-managed-inventory/vmi.module';
import { VendorPortalModule } from './vendor-portal/vendor-portal.module';
import { WarehouseExecutionModule } from './warehouse-execution/warehouse-execution.module';
import { EhsModule } from './ehs/ehs.module';
import { RebateManagementModule } from './rebate-management/rebate-management.module';
import { IotMonitoringModule } from './iot-monitoring/iot-monitoring.module';
import { AdvancedDocumentIntelligenceModule } from './advanced-document-intelligence/advanced-document-intelligence.module';
import { BusinessNetworkModule } from './business-network/business-network.module';
import { AiContentGenerationModule } from './ai-content-generation/ai-content-generation.module';
import { LLMOrchestrationModule } from './llm-orchestration/llm-orchestration.module';
import { VectorSearchModule } from './vector-search/vector-search.module';
import { ColdChainModule } from './cold-chain-management/cold-chain.module';
import { FacilityManagementModule } from './facility-management/facility-management.module';
import { FacilityModule } from './facility-management/facility.module';
import { EventStoreModule } from './event-store/event-store.module';
import { EnergyManagementModule } from './energy-management/energy-management.module';
import { MdmModule } from './mdm/mdm.module';

// New Expansion Cycle 2026 ï¿½ API Governance, SDK Generation & Webhook Reliability
import { ApiGovernanceModule } from './api-governance/api-governance.module';
import { SdkGenerationModule } from './sdk-generation/sdk-generation.module';
import { WebhookReliabilityModule } from './webhook-reliability/webhook-reliability.module';
import { EdiModule } from './edi/edi.module';
import { PredictiveAnalyticsModule } from './predictive-analytics/predictive-analytics.module';
import { ScimModule } from './scim/scim.module';
import { KeyVaultModule } from './key-vault/key-vault.module';
import { ChannelPartnerModule } from './channel-partner/channel-partner.module';
import { PointOfSaleModule } from './point-of-sale/point-of-sale.module';
import { TimeTrackingModule } from './time-tracking/time-tracking.module';

// Ecosystem Expansion ï¿½ Distributed Saga Orchestration Engine
import { SagaOrchestrationModule } from './saga-orchestration/saga-orchestration.module';
// Ecosystem Expansion ï¿½ API Monetization & Developer Portal
import { ApiMonetizationModule } from './api-monetization/api-monetization.module';
// Ecosystem Expansion ï¿½ Embedded Report Builder
import { EmbeddedReportingModule } from './embedded-reporting/embedded-reporting.module';
// Ecosystem Expansion ï¿½ Event Sourcing & Temporal Replay
import { EventSourcingModule } from './event-sourcing/event-sourcing.module';
// Ecosystem Expansion ï¿½ Master Data Golden Record & Data Quality
import { GoldenRecordModule } from './golden-record/golden-record.module';

// Advanced AI Model Registry Extension - Production-grade monitoring, retraining, governance
import { AiModelRegistryExtModule } from './ai-model-registry-ext/ai-model-registry-extended.module';

// Ecosystem Wiring ï¿½ previously unregistered business modules now integrated
import { MLOpsPlatformModule } from './mlops-platform/mlops-platform.module';
import { FeatureFlaggingModule } from './feature-flagging/feature-flagging.module';
import { RegulatoryModule } from './regulatory/regulatory.module';
import { GrantsModule } from './grants-management/grants.module';
import { KnowledgeGraphModule } from './knowledge-graph/knowledge-graph.module';
import { CarbonAccountingModule } from './carbon-accounting/carbon-accounting.module';
import { ProcessMiningModule } from './process-mining/process-mining.module';
import { IoTDigitalTwinModule } from './iot-digital-twin/iot-digital-twin.module';
import { RiskManagementModule } from './risk-management/risk-management.module';
import { RoyaltyModule } from './royalty-management/royalty.module';
import { SupplierPortalModule } from './supplier-portal/supplier-portal.module';
import { WarehouseManagementModule } from './warehouse-management/warehouse-management.module';
import { FinancialManagementModule } from './financial-management/financial-management.module';
import { ContractManagementModule } from './contract-management/contract-management.module';
import { ApiGatewayAdvancedModule } from './api-gateway-advanced/api-gateway-advanced.module';
// excluded: advanced-analytics-platform (broken orphan module)
import { BiModule } from './business-intelligence/bi.module';

// Expansion cycle 2026-12-21 ï¿½ accounts payable & invoice automation
import { AccountsPayableModule } from './accounts-payable/accounts-payable.module';

// Expansion cycle 2026-12-31 ï¿½ procurement savings & cost avoidance
import { ProcurementSavingsModule } from './procurement-savings/procurement-savings.module';

// Expansion cycle 2026-12-31 ï¿½ procurement policy & approval matrix
import { ProcurementPolicyModule } from './procurement-policy/procurement-policy.module';

// New Expansion Modules (built this cycle)
import { FeatureTargetingModule } from './feature-targeting/feature-targeting.module';
import { FinancialCloseModule } from './financial-close/financial-close.module';
import { EdiGatewayModule } from './edi-gateway/edi-gateway.module';
import { MftModule } from './managed-file-transfer/mft.module';
import { CustomerHealthScoringModule } from './customer-health-scoring/customer-health-scoring.module';

// Expansion cycle 2026-12-21 ï¿½ financial crime & equity
import { AmlModule } from './aml-screening/aml.module';
import { EquityModule } from './equity-management/equity.module';
import { SoxModule } from './sox-compliance/sox.module';

// Expansion cycle 2026-12-22 ï¿½ fleet, lending & franchise ecosystems
import { FleetModule } from './fleet-management/fleet.module';
import { LendingModule } from './lending/lending.module';
import { FranchiseModule } from './franchise/franchise.module';
import { IotEdgeComputingModule } from './iot-edge-computing/iot-edge-computing.module';
import { SmartContractManagementModule } from './smart-contract-management/smart-contract-management.module';
import { FederatedLearningModule } from './federated-learning/federated-learning.module';
import { DataLineageModule } from './data-lineage/data-lineage.module';

// Expansion cycle 2027-01 ï¿½ orphaned subsystems now wired into the platform
import { ContainerDemurrageModule } from './container-demurrage/container-demurrage.module';
import { WithholdingTaxModule } from './withholding-tax/withholding-tax.module';
import { TaxEngineModule } from './tax-engine/tax-engine.module';
import { SettlementModule } from './settlement/settlement.module';
import { ReferralModule } from './referral/referral.module';
import { RebatesModule } from './rebates/rebates.module';
import { IncomingInspectionModule } from './incoming-inspection/incoming-inspection.module';
import { ExperimentationPlatformModule } from './experimentation-platform/experimentation-platform.module';
import { GovernanceRiskComplianceModule } from './governance-risk-compliance/governance-risk-compliance.module';
import { EhsManagementModule } from './ehs-management/ehs-management.module';
import { MobileApiModule } from './mobile-api/mobile-api.module';
import { DocumentIntelligenceModule } from './document-intelligence/document-intelligence.module';
import { DeveloperExperienceModule } from './developer-experience-platform/developer-experience.module';
import { PredictiveSupplyChainModule } from './predictive-supply-chain/predictive-supply-chain.module';
import { InventoryOptimizationModule } from './inventory-optimization/inventory-optimization.module';
import { PublicMarketplaceModule } from './public-marketplace/public-marketplace.module';
import { IoTEdgeModule } from './iot-edge/iot-edge.module';
import { BlockchainProvenanceModule } from './blockchain-provenance/blockchain-provenance.module';
import { GeoCommerceModule } from './geo-commerce/geo-commerce.module';
import { RealtimeAnalyticsModule } from './realtime-analytics/realtime-analytics.module';
import { GiftCardModule } from './gift-card/gift-card.module';

// Expansion cycle 2026-12 ï¿½ Intelligent Operations & Connected Ecosystem
import { OperationalCockpitModule } from './operational-cockpit/operational-cockpit.module';
import { BusinessRulesEngineModule } from './business-rules-engine/business-rules-engine.module';
import { ReportBuilderModule } from './report-builder/report-builder.module';
import { SmartIntegrationHubModule } from './smart-integration-hub/smart-integration-hub.module';

// Expansion cycle ï¿½ AI anomaly & fraud detection engine
import { AnomalyDetectionModule } from './ai-anomaly-detection/anomaly-detection.module';

// Expansion cycle ï¿½ Multi-Tier Supply Chain Mapping (tier-n visibility)
import { SupplyChainMappingModule } from './supply-chain-mapping/supply-chain-mapping.module';

// Expansion cycle ï¿½ Contract Clause Intelligence (NLP extraction & risk scoring)
import { ContractClauseIntelligenceModule } from './contract-clause-intelligence/contract-clause-intelligence.module';

// Expansion cycle ï¿½ Dynamic Pricing Engine (market/demand-based pricing)
import { DynamicPricingModule } from './dynamic-pricing-engine/dynamic-pricing.module';

// Expansion cycle 2026-12-02 ï¿½ Enhanced Security, BI Platform & Event Sourcing
import { AdvancedBIPlatformModule } from './advanced-bi-platform/advanced-bi-platform.module';
import { DomainEventsExpandedService } from './events/domain-events-expanded.service';

// New Ecosystem Expansion Cycle ï¿½ Autonomous Procurement & Intelligence Platform
import { AutonomousProcurementModule } from './autonomous-procurement/autonomous-procurement.module';
import { SupplyChainControlTowerModule } from './supply-chain-control-tower/supply-chain-control-tower.module';
import { AdvancedSpendIntelligenceModule } from './advanced-spend-intelligence/advanced-spend-intelligence.module';
import { ContractIntelligencePlatformModule } from './contract-intelligence-platform/contract-intelligence-platform.module';
import { SupplierCollaborationNetworkModule } from './supplier-collaboration-network/supplier-collaboration-network.module';
import { PredictiveRiskIntelligenceModule } from './predictive-risk-intelligence/predictive-risk-intelligence.module';

// New Advanced Expansion Modules
import { RevenueForecastingModule } from './revenue-forecasting/revenue-forecasting.module';
import { CashFlowForecastingModule } from './cash-flow-forecasting/cash-flow-forecasting.module';
import { SupplierRiskIntelligenceModule } from './supplier-risk-intelligence/supplier-risk-intelligence.module';
import { AutomatedReconciliationModule } from './automated-reconciliation/automated-reconciliation.module';
import { BlockchainSmartContractsModule } from './blockchain-smart-contracts/blockchain-smart-contracts.module';
import { DigitalTwinModule } from './digital-twin/digital-twin.module';
import { WarehouseAutomationModule } from './warehouse-automation/warehouse-automation.module';

// AI Decision Intelligence Hub
import { AiDecisionIntelligenceModule } from './ai-decision-intelligence/ai-decision-intelligence.module';

// Unified Risk Radar & Early Warning System
import { RiskRadarModule } from './risk-radar/risk-radar.module';

// Expansion cycle ï¿½ dormant subsystems completed into running verticals
import { IPPortfolioModule } from './ip-portfolio/ip-portfolio.module';
import { FreightAuditModule } from './freight-audit/freight-audit.module';
import { DocumentGenerationModule } from './document-generation/document-generation.module';

// ============================================================
// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12 (Industry-Grade)
// AI/ML Platform ï¿½ Event Streaming ï¿½ SaaS Multi-Tenancy ï¿½
// Healthcare Compliance ï¿½ Manufacturing Execution ï¿½
// Retail Commerce ï¿½ Advanced Security & Compliance
// ============================================================
import { QualityOperationsCenterModule } from './quality-operations-center/quality-operations-center.module';
    import { ComplianceManagementModule } from './compliance-management/compliance-management.module';
    import { SecurityAuditModule } from './security-audit/security-audit.module';
import { OrganizationRoleRequestModule } from './iam/organization-role-request.module';
import { OrganizationSecuritySettingsModule } from './iam/organization-security-settings.module';
import { AiMlPlatformModule } from './ai-ml-platform/ai-ml-platform.module';
import { EventStreamingPlatformModule } from './event-streaming-platform/event-streaming-platform.module';
import { SaasPlatformModule } from './saas-platform/saas-platform.module';
import { HealthcareComplianceModule } from './healthcare-compliance/healthcare-compliance.module';
import { ManufacturingExecutionModule } from './manufacturing-execution/manufacturing-execution.module';
import { RetailCommerceModule } from './retail-commerce/retail-commerce.module';
import { AdvancedSecurityComplianceModule } from './advanced-security-compliance/advanced-security-compliance.module';

// MASSIVE ECOSYSTEM EXPANSION - Advanced Analytics Dashboard
import { AdvancedAnalyticsDashboardModule } from './advanced-analytics-dashboard/advanced-analytics-dashboard.module';

// API Governance Platform

// Developer Experience Platform

// SDK Generation Platform

// ============================================================
// NEW EXPANSION CYCLE ï¿½ Security, Compliance & Intelligence Modules
// Blockchain Smart Contract Audit ï¿½ ML Model Drift Detection ï¿½
// E-Invoicing Compliance Engine ï¿½ API Developer Portal ï¿½
// Customer 360 View ï¿½ Denied Party Screening
// ============================================================
import { BlockchainSmartContractAuditModule } from './blockchain-smart-contract-audit/blockchain-smart-contract-audit.module';
import { MlModelDriftDetectionModule } from './ml-model-drift-detection/ml-model-drift-detection.module';
import { EinvoicingComplianceEngineModule } from './einvoicing-compliance-engine/einvoicing-compliance-engine.module';
import { ApiDeveloperPortalModule } from './api-developer-portal/api-developer-portal.module';
import { Customer360ViewModule } from './customer-360-view/customer-360-view.module';
import { DeniedPartyScreeningModule } from './denied-party-screening/denied-party-screening.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Price Waterfall & Margin Leakage Analytics
import { PriceWaterfallModule } from './price-waterfall/price-waterfall.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- MRO & Spare Parts Management
import { MROSparePartsModule } from './mro-spare-parts/mro-spare-parts.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Delegation & Authority Matrix
import { DelegationAuthorityModule } from './delegation-authority/delegation-authority.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Revenue Leakage Detection
import { RevenueLeakageModule } from './revenue-leakage/revenue-leakage.module';

// ============================================================
// NEW CYCLE ï¿½ Enterprise Intelligence & Autonomous Operations
// Enterprise Integration Bus ï¿½ Master Data Management ï¿½
// Process Mining ï¿½ Blockchain Escrow Payments ï¿½
// Carbon Accounting & Science-Based Targets
// ============================================================
import { EnterpriseIntegrationBusModule } from './enterprise-integration-bus/enterprise-integration-bus.module';
import { MasterDataManagementModule } from './master-data-management/master-data-management.module';
import { BlockchainEscrowPaymentsModule } from './blockchain-escrow-payments/blockchain-escrow-payments.module';
import { CarbonScienceTargetsModule } from './carbon-science-targets/carbon-science-targets.module';

// New cycle ï¿½ Supply Chain Orchestration & Control Tower
import { SupplyChainOrchestrationModule } from './supply-chain-orchestration/supply-chain-orchestration.module';

// CPM Advanced Planning ï¿½ MRP, Scheduling, Capacity, Demand Planning
import { CPMAdvancedPlanningModule } from './cpm-advanced-planning/cpm-advanced-planning.module';

// Expansion cycle 2027-01-02 ï¿½ hazardous materials, ePOD and consignment inventory
import { HazmatModule } from './hazardous-materials/hazardous-materials.module';
import { EpodModule } from './electronic-proof-of-delivery/electronic-proof-of-delivery.module';
import { ConsignmentModule } from './consignment-inventory/consignment.module';

// Data Import & Validation Hub ï¿½ bulk import with field mapping, validation and transactional commit
import { DataImportModule } from './data-import/data-import.module';
import { B2bCommerceCheckoutModule } from './b2b-commerce-checkout/b2b-commerce-checkout.module';
import { AiAgentExecutionEngineModule } from './ai-agent-execution-engine/ai-agent-execution-engine.module';
import { PerformanceModule as PerformanceManagementModule } from './performance-management/performance.module';

// ============================================================
// INDUSTRY-GRADE EXPANSION CYCLE ï¿½ dormant subsystems activated
// ============================================================
// AI agent marketplace (publish / install / review / execute agent templates)
import { AiAgentMarketplaceModule } from './ai-agent-marketplace/ai-agent-marketplace.module';
// Multi-agent swarm runtime (topologies, task routing, consensus)
import { AIAgentSwarmModule } from './ai-agent-swarm/ai-agent-swarm.module';
// IoT telemetry pipeline (devices, ingest, rules)
import { IotModule } from './iot/iot.module';
// Complaint management (tickets, SLA, escalation, feedback)
import { ComplaintManagementModule } from './complaint-management/complaint-management.module';
// Reliability engineering (SLOs, error budgets, blameless postmortems, runbooks)
import { ReliabilityEngineeringModule } from './reliability-engineering/reliability-engineering.module';

// ============================================================
// INDUSTRY-GRADE ADVANCED CAPABILITIES EXPANSION MODULES
// ============================================================
import { QuantumOptimizationModule } from './quantum-optimization/quantum-optimization.module';
import { MultiCloudOrchestrationModule } from './multi-cloud-orchestration/multi-cloud-orchestration.module';
import { FederationModule } from './api-federation/api-federation.module';
import { StreamingAnalyticsModule } from './streaming-analytics/streaming-analytics.module';
import { SemanticReasoningModule } from './semantic-reasoning/semantic-reasoning.module';
// NEW EXPANSION CYCLE 2026-12-07 - AI/ML Advanced Capabilities
import { AutoMLModule } from './automl/automl.module';
import { MlExplainabilityModule } from './ml-explainability/ml-explainability.module';
import { AiBusinessRulesModule } from './ai-business-rules/ai-business-rules.module';
// Expansion cycle 2026-12-02 - dormant business module activated
import { FleetManagementModule } from './fleet-management/fleet-management.module';

// Ecosystem completion ï¿½ contract lifecycle, risk analytics, orchestration,
// procurement intelligence, tax compliance, developer platform, i18n and P2P matching
// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026 â€” Governance & Execution Intelligence:
// obligation register, benefits realisation, data contracts, decision log,
// policy-as-code evaluation engine and AI FinOps metering.
import { ObligationRegisterModule } from './obligation-register/obligation-register.module';
import { BenefitsRealizationModule } from './benefits-realization/benefits-realization.module';
import { DataContractsModule } from './data-contracts/data-contracts.module';
import { DecisionRegisterModule } from './decision-register/decision-register.module';
import { PolicyAsCodeModule } from './policy-as-code/policy-as-code.module';
import { AiFinopsModule } from './ai-finops/ai-finops.module';
import { AdvancedClmModule } from './advanced-clm/advanced-clm.module';
import { AdvancedRiskAnalyticsModule } from './advanced-risk-analytics/advanced-risk-analytics.module';
import { AdvancedSupplyChainOrchestrationModule } from './advanced-supply-chain-orchestration/advanced-supply-chain-orchestration.module';
import { AiProcurementIntelligenceModule } from './ai-procurement-intelligence/ai-procurement-intelligence.module';
import { ComplianceModule } from './compliance/compliance.module';
import { DeveloperPlatformModule } from './developer-platform/developer-platform.module';
import { I18nLocalizationPlatformModule } from './i18n-localization-platform/i18n-localization-platform.module';
import { P2PMatchModule } from './p2p-match/p2p-match.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 ï¿½ missing enterprise capabilities
import { ThirdPartyRiskManagementModule } from './third-party-risk-management/third-party-risk-management.module';
import { BusinessContinuityManagementModule } from './business-continuity-management/business-continuity-management.module';
import { PayrollManagementModule } from './payroll-management/payroll-management.module';
import { FpnaModule } from './fpna/fpna.module';
import { DataProductMarketplaceModule } from './data-product-marketplace/data-product-marketplace.module';
import { AiRedTeamingModule } from './ai-red-teaming/ai-red-teaming.module';
import { CloudFinopsModule } from './cloud-finops/cloud-finops.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 ï¿½ Advanced AI/ML & Intelligence Platform
import { MlFeatureStoreAdvancedModule } from './ml-feature-store-advanced/ml-feature-store-advanced.module';
import { GraphQLFederationGatewayModule } from './graphql-federation-gateway/graphql-federation-gateway.module';
import { ProcessMiningAdvancedModule } from './process-mining-advanced/process-mining-advanced.module';
import { CollaborativeIntelligenceEngineModule } from './collaborative-intelligence-engine/collaborative-intelligence-engine.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 ï¿½ Advanced Workflow & Event Streaming
import { AdvancedWorkflowOrchestrationModule } from './advanced-workflow-orchestration/advanced-workflow-orchestration.module';
import { EventStreamingPlatformV2Module } from './event-streaming-platform-v2/event-streaming-platform-v2.module';
import { IntegrationConnectorsLibraryModule } from './integration-connectors-library/integration-connectors-library.module';
import { AIMLPlatformAdvancedModule } from './ai-ml-platform-advanced/ai-ml-platform-advanced.module';
import { CrossModuleIntelligenceHubModule } from './cross-module-intelligence-hub/cross-module-intelligence-hub.module';

// NEW MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 â€” Advanced Platform Capabilities
import { AiCodeGenerationModule } from './ai-code-generation/ai-code-generation.module';
import { ChaosEngineeringModule } from './chaos-engineering/chaos-engineering.module';
import { CustomerJourneyModule } from './customer-journey-orchestration/customer-journey.module';
import { ApiCompositionModule } from './api-composition/api-composition.module';

// NEW MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 ï¿½ Cross-Module Intelligence & Integration Hub
import { CrossModuleIntelligenceEngineModule } from './cross-module-intelligence-engine/cross-module-intelligence-engine.module';
import { IntegrationHubAdvancedModule } from './integration-hub-advanced/integration-hub-advanced.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 -- Advanced AI/ML Capabilities
import { AiModelFinetuningModule } from './ai-model-finetuning/ai-model-finetuning.module';
import { AiExplainabilityModule } from './ai-explainability/ai-explainability.module';
import { SecurityOperationsCenterModule } from './security-operations-center/security-operations-center.module';
import { UniversalDataFabricModule } from './universal-data-fabric/universal-data-fabric.module';
import { IntelligentProcessAutomationModule } from './intelligent-process-automation/intelligent-process-automation.module';

// MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- New Industry-Grade Modules
import { AdvancedApiLifecycleModule } from './advanced-api-lifecycle/advanced-api-lifecycle.module';
import { AdvancedWorkflowBpmnModule } from './advanced-workflow-bpmn/advanced-workflow-bpmn.module';
import { AiCodeAssistantModule } from './ai-code-assistant/ai-code-assistant.module';
import { AiFinancialPlanningModule } from './ai-financial-planning/ai-financial-planning.module';
import { AiSafetyAlignmentModule } from './ai-safety-alignment/ai-safety-alignment.module';
import { ApiDesignTestingModule } from './api-design-testing/api-design-testing.module';
import { AutomatedInsightGenerationModule } from './automated-insight-generation/automated-insight-generation.module';
import { AutomatedReconciliationEngineModule } from './automated-reconciliation-engine/automated-reconciliation-engine.module';
import { AutonomousOperationsModule } from './autonomous-operations/autonomous-operations.module';
import { AutonomousSupplyChainOrchestratorModule } from './autonomous-supply-chain-orchestrator/autonomous-supply-chain-orchestrator.module';
import { BlockchainTokenizationModule } from './blockchain-tokenization/blockchain-tokenization.module';
import { CarbonCreditTradingModule } from './carbon-credit-trading/carbon-credit-trading.module';
import { ChaosEngineeringFrameworkModule } from './chaos-engineering-framework/chaos-engineering-framework.module';
import { CollaborativePlanningEngineModule } from './collaborative-planning-engine/collaborative-planning-engine.module';
import { ComplianceAutomationEngineModule } from './compliance-automation-engine/compliance-automation-engine.module';
import { DataMeshModule } from './data-mesh/data-mesh.module';
import { DataMeshGovernanceModule } from './data-mesh-governance/data-mesh-governance.module';
import { DataQualityObservabilityModule } from './data-quality-observability/data-quality-observability.module';
import { DigitalTwinOrchestratorModule } from './digital-twin-orchestrator/digital-twin-orchestrator.module';
import { DigitalTwinSimulationModule } from './digital-twin-simulation/digital-twin-simulation.module';
import { DigitalTwinSimulationEngineModule } from './digital-twin-simulation-engine/digital-twin-simulation-engine.module';
import { DynamicSupplyChainOptimizerModule } from './dynamic-supply-chain-optimizer/dynamic-supply-chain-optimizer.module';
import { ESGIntelligencePlatformModule } from './esg-intelligence-platform/esg-intelligence-platform.module';
import { IntelligentDocumentPipelineModule } from './intelligent-document-pipeline/intelligent-document-pipeline.module';
import { MultiTenantBillingPlatformModule } from './multi-tenant-billing-platform/multi-tenant-billing-platform.module';
import { MultimodalAiAgentsModule } from './multimodal-ai-agents/multimodal-ai-agents.module';
import { NaturalLanguageQueryEngineModule } from './natural-language-query-engine/natural-language-query-engine.module';
import { OperationalTransformationModule } from './operational-transformation/operational-transformation.module';
import { PredictiveMaintenanceMlModule } from './predictive-maintenance-ml/predictive-maintenance-ml.module';
import { PrivacyEnhancingTechModule } from './privacy-enhancing-tech/privacy-enhancing-tech.module';
import { QuantumReadyCryptoModule } from './quantum-ready-crypto/quantum-ready-crypto.module';
import { RealTimeStreamingAnalyticsModule } from './real-time-streaming-analytics/real-time-streaming-analytics.module';
import { RpaOrchestrationModule } from './rpa-orchestration/rpa-orchestration.module';
import { SmartContractIntelligenceModule } from './smart-contract-intelligence/smart-contract-intelligence.module';
import { SupplyChainRiskModelingModule } from './supply-chain-risk-modeling/supply-chain-risk-modeling.module';
import { UnifiedAnalyticsModule } from './unified-analytics/unified-analytics.module';
import { UniversalProtocolAdaptersModule } from './universal-protocol-adapters/universal-protocol-adapters.module';
import { ZeroTrustNetworkAccessModule } from './zero-trust-network-access/zero-trust-network-access.module';
import { ConflictMineralsModule } from './conflict-minerals/conflict-minerals.module';
import { SloReliabilityPlatformModule } from './slo-reliability-platform/slo-reliability-platform.module';
import { CalibrationModule } from './calibration/calibration.module';

@Module({
  imports: [
    ReturnManagementModule,
    PrmModule,
    AtpModule,
    // Expansion cycle 2026-12-18
    WorkforceModule,
    CustomsModule,
    BomModule,
    TrainingModule,
    LeaseModule,
    FleetModule,
    LendingModule,
    FranchiseModule,
    IotEdgeComputingModule,
    SmartContractManagementModule,
    FederatedLearningModule,
    DataLineageModule,
    IndirectTaxModule,
    RecruitingModule,
    LimsModule,
    // Expansion cycle 2026-12-20 ï¿½ finance & operations
    TransferPricingModule,
    JointVentureModule,
    JobCostingModule,
    // New Expansion Modules
    AdvancedQualityModule,
    MLFeatureStoreModule,
    CpqModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ScheduleModule.forRoot({
      cronJobs: process.env.DISABLE_SCHEDULERS !== 'true',
      intervals: process.env.DISABLE_SCHEDULERS !== 'true',
      timeouts: process.env.DISABLE_SCHEDULERS !== 'true',
    }),
    BullModule.forRootAsync({
      useFactory: () => {
        const redisUrl = process.env.REDIS_URL;
        if (redisUrl) {
          const parsed = new URL(redisUrl);
          return {
            connection: {
              host: parsed.hostname || '127.0.0.1',
              port: parsed.port ? parseInt(parsed.port, 10) : 6379,
              username: parsed.username
                ? decodeURIComponent(parsed.username)
                : undefined,
              password: parsed.password
                ? decodeURIComponent(parsed.password)
                : undefined,
              db:
                parsed.pathname && parsed.pathname.length > 1
                  ? parseInt(parsed.pathname.slice(1), 10)
                  : undefined,
              tls: parsed.protocol === 'rediss:' ? {} : undefined,
            },
          };
        }
        return {
          connection: {
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: parseInt(process.env.REDIS_PORT || '6379', 10),
            password: process.env.REDIS_PASSWORD || undefined,
          },
        };
      },
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => databaseConfig,
      dataSourceFactory: async (options) => {
        const dataSource = new DataSource(options!);
        await dataSource.initialize();
        if (
          process.env.DB_BOOTSTRAP_SCHEMA !== 'false' &&
          process.env.DB_SYNCHRONIZE !== 'true' &&
          process.env.DB_SCHEMA_RECONCILE !== 'false'
        ) {
          const queryRunner = dataSource.createQueryRunner();
          try {
            await reconcileSchema(dataSource, queryRunner, {
              dryRun: process.env.DB_SCHEMA_RECONCILE_DRY_RUN === 'true',
              logger: new Logger('SchemaBootstrap'),
            });
            (dataSource as any).__schemaReconciled = true;
          } finally {
            await queryRunner.release();
          }
        }
        return dataSource;
      },
    }),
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
    IdempotencyModule,
    // Business Modules
    CatalogModule,
    PublicProfileModule,
    ProcurementModule,
    MarketplaceModule,
    DisputeModule,
    OperationsModule,
    OperationsCommandCenterModule,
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
    // Extended IAM Capabilities
    AdvancedIamModule,
    // Ecosystem Expansion - Core Business Modules
    CrmModule,
    CommissionModule,
    FavoritesModule,
    ContractsModule,
    ContractRenewalModule,
    ClmModule,
    AdvancedComplianceModule,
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
    RealtimeCollaborationEngineModule,
    PmModule,
    // Ecosystem Expansion - Financial Modules
    FinancialAnalyticsModule,
    DepreciationModule,
    BudgetsModule,
    WalletModule,
    TreasuryCashManagementModule,
    CashFlowOptimizationModule,
    TreasuryPaymentFactoryModule,
    CollectionsModule,
    YardDockModule,
    FreightClaimsModule,
    IndustrialHygieneModule,
    PermitToWorkModule,
    FtzDrawbackModule,
    SupplierCorrectiveActionModule,
    PackagingComplianceModule,
    KittingModule,
    RetentionModule,
    PcardModule,
    DynamicDiscountingModule,
    IntercompanyBillingModule,
    PunchoutModule,
    ConsolidationModule,
    CashPoolingModule,
    FxHedgingModule,
    BankPaymentHubModule,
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
    QualityControlPlanModule,
    // Ecosystem Expansion - AI & Intelligence
    AiModule,
    AiIntelligenceModule,
    CrossModuleIntelligenceModule,
    GraphQLModule,
    SupplyChainScenarioPlannerModule,
    AdvancedAnalyticsModule,
    AnalyticsReportsModule,
    PlmModule,
    SupplyChainIntelligenceModule,
    SustainabilityModule,
    WaterStewardshipModule,
    BiodiversityImpactModule,
    NatureRiskModule,
    ProductCarbonFootprintModule,
    ChangeManagementModule,
    StatusPageModule,
    ProvenanceModule,
    SupplierIntelligenceModule,
    SpendAnalyticsModule,
    IntelligentDocumentProcessingModule,
    PredictiveMaintenanceModule,
    PredictiveAnalyticsPlatformModule,
    AdvancedReportingModule,
    // Intelligence Hub - Cross-module AI orchestration, insights, decisions, briefings, scenarios, anomalies
    IntelligenceHubModule,
    // Predictive Intelligence - Multi-horizon forecasting, scenario planning, accuracy tracking
    PredictiveIntelligenceModule,
    // New AI Agent Orchestration & Content Generation
    AiAgentOrchestrationModule,
    AIAgentOrchestrationModule,
    AiProcurementNegotiationModule,
    // AI Model Registry
    AiModelRegistryModule,
    // Workflow Template Marketplace
    WorkflowTemplateModule,
    // Integration Marketplace
    IntegrationMarketplaceModule,
    // Advanced Analytics Platform
    AdvancedAnalyticsPlatformModule,
    // AI Governance
    AiGovernanceModule,
    // Ecosystem Expansion - Automation & Integration
    AutomationModule,
    WorkflowEngineModule,
    IntegrationsModule,
    ApiGatewayModule,
    ApiManagementModule,
    MessagingModule,
    PushNotificationsModule,
    // New Advanced Platform Modules
    IntegrationHubModule,
    IntegrationConnectorsModule,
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
    // Conflict Mineral & Due Diligence (EU Conflict Minerals Regulation)
    ConflictMineralDueDiligenceModule,
    // Carbon Border Adjustment Mechanism (CBAM)
    CbamModule,
    // Working Capital & Reverse Factoring
    WorkingCapitalModule,
    // Ecosystem Expansion - Category Management
    CategoryManagementModule,
    // Ecosystem Expansion - Supplier Lifecycle Management
    // Ecosystem Expansion - Supply Chain Finance
    SupplyChainFinanceModule,
    // Ecosystem Expansion - Procurement Performance
    ProcurementPerformanceModule,
    ItsmModule,
    BarcodeModule,
    AssetModule,
    AssetsModule,
    AuctionModule,
    BankReconciliationModule,
    CalendarModule,
    DeveloperPortalModule,
    DigitalAssetsModule,
    ExpensesModule,
    FeatureExperimentsModule,
    FieldServiceModule,
    FreightModule,
    FxManagementModule,
    GroupBuyingModule,
    MarketplaceAdvancedModule,
    MarketplaceNetworkModule,
    MesModule,
    MLAnalyticsModule,
    OidcModule,
    ProcurementIntelligenceModule,
    PricingModule,
    PushNotificationModule,
    RiskModule,
    SecurityCenterModule,
    SsoSamlModule,
    StorageModule,
    StripeConnectModule,
    ZeroTrustSecurityModule,
    CostAllocationModule,
    InsuranceManagementModule,
    DataProtectionModule,
    BlockchainTraceabilityModule,
    CustomerSuccessModule,
    CustomerDataPlatformModule,
    ProductBundlesModule,
    ReturnsModule,
    CommunicationHubModule,
    IncidentManagementModule,
    DataGovernancePlatformModule,
    // Expansion cycle ï¿½ analytics engine, SIEM, white-label and integrations
    RealtimeAnalyticsEngineModule,
    SecuritySiemModule,
    WhiteLabelPlatformModule,
    // Expansion cycle ï¿½ credit control, marketing automation, lot genealogy, usage billing
    CreditManagementModule,
    // Wired Ecosystem Intelligence Modules
    AdvancedContractIntelligenceModule,
    AISupplierRiskIntelligenceModule,
    SupplyChainDigitalTwinModule,
    CampaignsModule,
    LoyaltyModule,
    // Cycle 2026-12-19 ï¿½ General Ledger, Recruitment, Performance & Vulnerability Management
    GeneralLedgerModule,
    RecruitmentModule,
    PerformanceModule,
    VulnerabilityModule,
    EmployeeOnboardingModule,
    CompensationModule,
    EinvoicingModule,
    TradeFinanceModule,
    CircularEconomyModule,
    GenerativeAiModule,
    GenerativeContractIntelligenceModule,
    LotTraceabilityModule,
    UsageBillingModule,
    SupplierLifecycleManagementModule,
    CustomerPortalModule,
    EsgModule,
    EsignatureModule,
    GstModule,
    OrderCollaborationModule,
    OrderManagementModule,
    PimModule,
    RecallTraceabilityModule,
    RequisitionModule,
    ResilienceModule,
    RevenueRecognitionModule,
    SalesOperationsPlanningModule,
    SalesOrderModule,
    SupplierDiversityModule,
    VmiModule,
    VendorPortalModule,
    WarehouseExecutionModule,
    EhsModule,
    RebateManagementModule,
    IotMonitoringModule,
    AdvancedDocumentIntelligenceModule,
    BusinessNetworkModule,
    AiContentGenerationModule,
    LLMOrchestrationModule,
    VectorSearchModule,
    EventStoreModule,
    FacilityManagementModule,
    FacilityModule,
    ColdChainModule,
    EdiModule,
    PredictiveAnalyticsModule,
    ScimModule,
    KeyVaultModule,
    ChannelPartnerModule,
    PointOfSaleModule,
    TimeTrackingModule,
    // Ecosystem Wiring ï¿½ previously unregistered business modules now integrated
    MLOpsPlatformModule,
    FeatureFlaggingModule,
    RegulatoryModule,
    GrantsModule,
    KnowledgeGraphModule,
    CarbonAccountingModule,
    EnergyManagementModule,
    ProcessMiningModule,
    IoTDigitalTwinModule,
    RiskManagementModule,
    RoyaltyModule,
    SupplierPortalModule,
    WarehouseManagementModule,
    FinancialManagementModule,
    ContractManagementModule,
    ApiGatewayAdvancedModule,
    BiModule,
    // New Expansion Modules (built this cycle)
    FeatureTargetingModule,
    FinancialCloseModule,
    EdiGatewayModule,
    MftModule,
    CustomerHealthScoringModule,
    MdmModule,
    SoxModule,
    // New Expansion Cycle 2026 ï¿½ API Governance, SDK Generation & Webhook Reliability
    ApiGovernanceModule,
    SdkGenerationModule,
    WebhookReliabilityModule,
    // Travel & Expense Management
    TravelModule,
    // Expansion cycle 2026-12-21 ï¿½ accounts payable & invoice automation
    AccountsPayableModule,
    // Expansion cycle 2026-12-21 ï¿½ AML, transfer pricing & equity
    AmlModule,
    EquityModule,
    AnomalyDetectionModule,
    // Expansion cycle ï¿½ Multi-Tier Supply Chain Mapping (tier-n visibility)
    SupplyChainMappingModule,
    // Expansion cycle ï¿½ Contract Clause Intelligence (NLP extraction & risk scoring)
    ContractClauseIntelligenceModule,
    // Expansion cycle ï¿½ Dynamic Pricing Engine (market/demand-based pricing)
    DynamicPricingModule,
    // Expansion cycle 2026-12-31 ï¿½ procurement savings & cost avoidance
    ProcurementSavingsModule,
    // Expansion cycle 2026-12-31 ï¿½ procurement policy & approval matrix
    ProcurementPolicyModule,
    // New Ecosystem Expansion Cycle ï¿½ Autonomous Procurement & Intelligence Platform
    AutonomousProcurementModule,
    SupplyChainControlTowerModule,
    AdvancedSpendIntelligenceModule,
    ContractIntelligencePlatformModule,
    SupplierCollaborationNetworkModule,
    PredictiveRiskIntelligenceModule,

    // ---------------------------------------------------------------- CYCLE 2027-01
    // Orphaned subsystems (implemented but never registered) now wired in.
    ContainerDemurrageModule,
    WithholdingTaxModule,
    TaxEngineModule,
    SettlementModule,
    ReferralModule,
    RebatesModule,
    IncomingInspectionModule,
    ExperimentationPlatformModule,
    GovernanceRiskComplianceModule,
    EhsManagementModule,
    MobileApiModule,
    DocumentIntelligenceModule,
    DeveloperExperienceModule,
    PredictiveSupplyChainModule,
    InventoryOptimizationModule,
    PublicMarketplaceModule,
    IoTEdgeModule,
    BlockchainProvenanceModule,
    GeoCommerceModule,
    RealtimeAnalyticsModule,
    GiftCardModule,
    // Expansion cycle 2026-12 ï¿½ Intelligent Operations & Connected Ecosystem
    OperationalCockpitModule,
    BusinessRulesEngineModule,
    ReportBuilderModule,
    SmartIntegrationHubModule,
    // New Advanced Expansion Modules
    RevenueForecastingModule,
    CashFlowForecastingModule,
    SupplierRiskIntelligenceModule,
    AutomatedReconciliationModule,
    BlockchainSmartContractsModule,
    DigitalTwinModule,
    WarehouseAutomationModule,
    // AI Decision Intelligence Hub
    AiDecisionIntelligenceModule,
    // Unified Risk Radar & Early Warning System
    RiskRadarModule,
    // Dormant subsystems completed into running verticals
    IPPortfolioModule,
    FreightAuditModule,
    DocumentGenerationModule,
    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12 (Industry-Grade)
    // ============================================================
    AiMlPlatformModule,
    EventStreamingPlatformModule,
    SaasPlatformModule,
    HealthcareComplianceModule,
    ManufacturingExecutionModule,
    RetailCommerceModule,
    AdvancedSecurityComplianceModule,
    // Quality Operations Center - Advanced Quality Management System
    QualityOperationsCenterModule,
    // Compliance Management System
    ComplianceManagementModule,
    // Security & Organization Modules
    SecurityAuditModule,
    OrganizationRoleRequestModule,
    OrganizationSecuritySettingsModule,
    // New cycle ï¿½ Supply Chain Orchestration & Control Tower
    SupplyChainOrchestrationModule,

    // New cycle ï¿½ Enterprise Intelligence & Autonomous Operations
    EnterpriseIntegrationBusModule,
    MasterDataManagementModule,
    BlockchainEscrowPaymentsModule,
    CarbonScienceTargetsModule,
    // CPM Advanced Planning Ecosystem
    CPMAdvancedPlanningModule,
    SagaOrchestrationModule,
    EventSourcingModule,
    GoldenRecordModule,
    ApiMonetizationModule,
    EmbeddedReportingModule,
    // Expansion cycle 2027-01-02 ï¿½ hazardous materials, ePOD and consignment inventory
    HazmatModule,
    EpodModule,
    ConsignmentModule,

    // AI Agent Execution Engine - Full orchestration, worker pools, monitoring
    // Data Import & Validation Hub
    AiAgentExecutionEngineModule,
    PerformanceManagementModule,
    DataImportModule,
    // B2B Commerce Checkout ï¿½ cart, multi-supplier split checkout, payment splits
    B2bCommerceCheckoutModule,

    // MASSIVE ECOSYSTEM EXPANSION - Advanced Analytics Dashboard
    AdvancedAnalyticsDashboardModule,
    // Executive Command Center & Board Reporting

    // New Expansion Cycle ï¿½ Security, Compliance & Intelligence Modules
    BlockchainSmartContractAuditModule,
    MlModelDriftDetectionModule,
    EinvoicingComplianceEngineModule,
    ApiDeveloperPortalModule,
    Customer360ViewModule,
    DeniedPartyScreeningModule,

    // ============================================================
    // INDUSTRY-GRADE ADVANCED CAPABILITIES EXPANSION MODULES
    // ============================================================
    QuantumOptimizationModule,
    MultiCloudOrchestrationModule,
    FederationModule,
    StreamingAnalyticsModule,
    SemanticReasoningModule,
    PostQuantumCryptoModule,
    // NEW EXPANSION CYCLE 2026-12-07 - AI/ML Advanced Capabilities
    AutoMLModule,
    MlExplainabilityModule,
    AiBusinessRulesModule,
    // Advanced AI Model Registry Extension - Production-grade monitoring, retraining, governance
    AiModelRegistryExtModule,
    // Expansion cycle 2026-12-02 ï¿½ Export control & MRP planning
    TradeComplianceModule,
    MrpModule,
    // Expansion cycle 2026-12-02 ï¿½ BI Platform & Data Lineage
    AdvancedBIPlatformModule,
    // Expansion cycle ï¿½ AI agent marketplace (publish/install/review agents)
    AiAgentMarketplaceModule,
    // Multi-agent swarm runtime (topologies, task routing, consensus)
    AIAgentSwarmModule,
    // IoT telemetry pipeline (devices, ingest, rules)
    IotModule,
    // Complaint management (tickets, SLA, escalation, feedback)
    ComplaintManagementModule,
    // Reliability engineering ï¿½ SLOs, error budgets, postmortems, runbooks
    ReliabilityEngineeringModule,
    FleetManagementModule,
    // Ecosystem completion
    ObligationRegisterModule,
    BenefitsRealizationModule,
    DataContractsModule,
    DecisionRegisterModule,
    PolicyAsCodeModule,
    AiFinopsModule,
    AdvancedClmModule,
    AdvancedRiskAnalyticsModule,
    AdvancedSupplyChainOrchestrationModule,
    AiProcurementIntelligenceModule,
    ComplianceModule,
    DeveloperPlatformModule,
    I18nLocalizationPlatformModule,
    P2PMatchModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07
    ThirdPartyRiskManagementModule,
    BusinessContinuityManagementModule,
    PayrollManagementModule,
    FpnaModule,
    DataProductMarketplaceModule,
    AiRedTeamingModule,
    CloudFinopsModule,
    // Digital Product Passport - EU ESPR / Battery Regulation compliance
    DigitalProductPassportModule,
    // Expansion cycle 2027-12-07 - CBAM Compliance (EU Carbon Border Adjustment Mechanism)
    CbamComplianceModule,
    // Expansion cycle 2027-12-07 - Skills Intelligence & Internal Talent Marketplace
    SkillsIntelligenceModule,
    // Expansion cycle 2027-12-07 - Nature & Biodiversity Risk (TNFD LEAP)
    NatureBiodiversityRiskModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 ï¿½ Advanced AI/ML & Intelligence Platform
    MlFeatureStoreAdvancedModule,
    GraphQLFederationGatewayModule,
    ProcessMiningAdvancedModule,
    CollaborativeIntelligenceEngineModule,

    // NEW MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 â€” Advanced Platform Capabilities
    AiCodeGenerationModule,
    ChaosEngineeringModule,
    CustomerJourneyModule,
    ApiCompositionModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Price Waterfall & Margin Leakage Analytics
    PriceWaterfallModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- MRO & Spare Parts Management
    MROSparePartsModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Delegation & Authority Matrix
    DelegationAuthorityModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- Revenue Leakage Detection
    RevenueLeakageModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 -- Advanced Workflow & Event Streaming
    AdvancedWorkflowOrchestrationModule,
    EventStreamingPlatformV2Module,
    IntegrationConnectorsLibraryModule,
    AIMLPlatformAdvancedModule,
    CrossModuleIntelligenceHubModule,

    // NEW MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 -- Cross-Module Intelligence & Integration Hub
    CrossModuleIntelligenceEngineModule,
    IntegrationHubAdvancedModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-07 -- Advanced AI/ML Capabilities
    AiModelFinetuningModule,
    AiExplainabilityModule,
    SecurityOperationsCenterModule,
    UniversalDataFabricModule,
    IntelligentProcessAutomationModule,

    // MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12-08 -- New Industry-Grade Modules
    AdvancedApiLifecycleModule,
    AdvancedWorkflowBpmnModule,
    AiCodeAssistantModule,
    AiFinancialPlanningModule,
    AiSafetyAlignmentModule,
    ApiDesignTestingModule,
    AutomatedInsightGenerationModule,
    AutomatedReconciliationEngineModule,
    AutonomousOperationsModule,
    AutonomousSupplyChainOrchestratorModule,
    BlockchainTokenizationModule,
    CarbonCreditTradingModule,
    ChaosEngineeringFrameworkModule,
    CollaborativePlanningEngineModule,
    ComplianceAutomationEngineModule,
    DataMeshModule,
    DataMeshGovernanceModule,
    DataQualityObservabilityModule,
    DigitalTwinOrchestratorModule,
    DigitalTwinSimulationModule,
    DigitalTwinSimulationEngineModule,
    DynamicSupplyChainOptimizerModule,
    ESGIntelligencePlatformModule,
    IntelligentDocumentPipelineModule,
    MultiTenantBillingPlatformModule,
    MultimodalAiAgentsModule,
    NaturalLanguageQueryEngineModule,
    OperationalTransformationModule,
    PredictiveMaintenanceMlModule,
    PrivacyEnhancingTechModule,
    QuantumReadyCryptoModule,
    RealTimeStreamingAnalyticsModule,
    RpaOrchestrationModule,
    SmartContractIntelligenceModule,
    SupplyChainRiskModelingModule,
    UnifiedAnalyticsModule,
    UniversalProtocolAdaptersModule,
    ZeroTrustNetworkAccessModule,
    ConflictMineralsModule,
    SloReliabilityPlatformModule,
    CalibrationModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    RuntimeReadinessService,
    AppService,
    SeederService,
    SchemaBootstrapService,
    DomainEventsExpandedService,
    { provide: APP_GUARD, useClass: MaintenanceGuard },
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor },
  ],
})
export class AppModule {}



