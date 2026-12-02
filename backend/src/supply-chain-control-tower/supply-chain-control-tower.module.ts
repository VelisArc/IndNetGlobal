import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { ControlTowerService } from './services/control-tower.service';
import { ControlTowerController } from './controllers/control-tower.controller';
import { ControlTowerDashboard } from './entities/control-tower-dashboard.entity';
import { ControlTowerAlert } from './entities/control-tower-dashboard.entity';
import { ControlTowerKPISnapshot } from './entities/control-tower-dashboard.entity';
import { ControlTowerScenario } from './entities/control-tower-dashboard.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';
import { InventoryItem, InventoryMovement } from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../shipment/entities/shipment.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { InventoryOptimizationModule } from '../inventory-optimization/inventory-optimization.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { PredictiveRiskIntelligenceModule } from '../predictive-risk-intelligence/predictive-risk-intelligence.module';
import { TransportModule } from '../transport/transport.module';
import { AdvancedQualityModule } from '../advanced-quality/advanced-quality.module';
import { AiModule } from '../ai/ai.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ControlTowerDashboard,
      ControlTowerAlert,
      ControlTowerKPISnapshot,
      ControlTowerScenario,
      Organization,
      User,
      Product,
      Supplier,
      InventoryItem,
      InventoryMovement,
      PurchaseOrder,
      Shipment,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => InventoryOptimizationModule),
    forwardRef(() => ForecastingModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => PredictiveRiskIntelligenceModule),
    forwardRef(() => TransportModule),
    forwardRef(() => AdvancedQualityModule),
    forwardRef(() => AiModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [ControlTowerController],
  providers: [ControlTowerService],
  exports: [ControlTowerService],
})
export class SupplyChainControlTowerModule {}