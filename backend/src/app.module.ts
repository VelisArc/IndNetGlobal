import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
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
import { MaintenanceMiddleware } from './middleware/maintenance.middleware';
import { FeedbackModule } from './feedback/feedback.module';
import { ApiKeysModule } from './auth/api-keys.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    TypeOrmModule.forRoot(databaseConfig),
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
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    SeederService,
    // Only one schema bootstrap may run: two independent OnApplicationBootstrap
    // services used to race on an empty database and both call synchronize().
    SchemaBootstrapService,
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // MAINTENANCE_MODE=true must actually gate every route. The middleware
    // itself exempts health probes, docs and payment webhooks.
    if (appConfig.maintenanceMode) {
      consumer.apply(MaintenanceMiddleware).forRoutes('*');
    }
  }
}
