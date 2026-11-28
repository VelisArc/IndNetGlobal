import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { DocumentModule } from '../document/document.module';
import { InventoryItem, InventoryMovement, Warehouse } from '../inventory/entities';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { User } from '../iam/entities/user.entity';
import { AdvancedAnalyticsController } from './controllers/advanced-analytics.controller';
import { Anomaly } from './entities/anomaly.entity';
import { Attribution } from './entities/attribution.entity';
import { Cohort } from './entities/cohort.entity';
import { Forecast } from './entities/forecast.entity';
import { Optimization } from './entities/optimization.entity';
import { Segment, Segmentation } from './entities/segmentation.entity';
import { AnomalyService } from './services/anomaly.service';
import { AttributionService } from './services/attribution.service';
import { CohortService } from './services/cohort.service';
import { DemandForecastingService } from './services/demand-forecasting.service';
import { ForecastService } from './services/forecast.service';
import { OptimizationService } from './services/optimization.service';
import { SegmentationService } from './services/segmentation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Anomaly,
      Attribution,
      Cohort,
      Forecast,
      Optimization,
      Segment,
      Segmentation,
      User,
      Product,
      PurchaseOrder,
      InventoryItem,
      InventoryMovement,
      Warehouse,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
    NotificationsModule,
    AuditModule,
    DocumentModule,
  ],
  controllers: [AdvancedAnalyticsController],
  providers: [
    JwtAuthGuard,
    OrgScopeGuard,
    RolesGuard,
    AnomalyService,
    AttributionService,
    CohortService,
    DemandForecastingService,
    ForecastService,
    OptimizationService,
    SegmentationService,
  ],
  exports: [
    AnomalyService,
    AttributionService,
    CohortService,
    DemandForecastingService,
    ForecastService,
    OptimizationService,
    SegmentationService,
  ],
})
export class AdvancedAnalyticsModule {}
