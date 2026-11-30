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
import { QualityModule } from './quality/quality.module';
import { SourcingModule } from './sourcing/sourcing.module';
import { FavoritesModule } from './favorites/favorites.module';
import { FxManagementModule } from './fx-management/module';
import { FeatureExperimentsModule } from './feature-experiments/module';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';
import { WarehouseExecutionModule } from './warehouse-execution/warehouse-execution.module';
import { RecallTraceabilityModule } from './recall-traceability/recall-traceability.module';
import { SalesOperationsPlanningModule } from './sales-operations-planning/sales-operations-planning.module';
import { SupplierDiversityModule } from './supplier-diversity/supplier-diversity.module';
import { VectorSearchModule } from './vector-search/vector-search.module';
import { KnowledgeGraphModule } from './knowledge-graph/knowledge-graph.module';
import { ProcessMiningModule } from './process-mining/process-mining.module';
import { ReturnManagementModule } from './return-management/return-management.module';
import { RealtimeAnalyticsModule } from './realtime-analytics/realtime-analytics.module';
import { RequisitionModule } from './requisition/requisition.module';
import { SalesOrderModule } from './sales-order/sales-order.module';
import { BarcodeModule } from './barcode/barcode.module';

@Module({
  imports: [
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
    QualityModule,
    SourcingModule,
    FavoritesModule,
    FxManagementModule,
    FeatureExperimentsModule,
    WarehouseExecutionModule,
    RecallTraceabilityModule,
    SalesOperationsPlanningModule,
    SupplierDiversityModule,
    VectorSearchModule,
    KnowledgeGraphModule,
    ProcessMiningModule,
    RealtimeAnalyticsModule,
    ReturnManagementModule,
    RequisitionModule,
    SalesOrderModule,
    BarcodeModule,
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