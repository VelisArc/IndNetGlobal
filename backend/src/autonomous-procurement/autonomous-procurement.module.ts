import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AutonomousProcurementService } from './services/autonomous-procurement.service';
import { AutonomousProcurementController } from './controllers/autonomous-procurement.controller';
import { AutonomousProcurementPolicy } from './entities/autonomous-procurement-policy.entity';
import { AutonomousProcurementExecution } from './entities/autonomous-procurement-execution.entity';
import { Product } from '../catalog/entities/product.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../procurement/entities/purchase-order-item.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { InventoryOptimizationModule } from '../inventory-optimization/inventory-optimization.module';
import { ForecastingModule } from '../forecasting/forecasting.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { BudgetsModule } from '../budgets/budgets.module';
import { ComplianceAdvancedModule } from '../compliance-advanced/compliance-advanced.module';
import { AiProcurementNegotiationModule } from '../ai-procurement-negotiation/ai-procurement-negotiation.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AutonomousProcurementPolicy,
      AutonomousProcurementExecution,
      Product,
      Supplier,
      PurchaseOrder,
      PurchaseOrderItem,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => InventoryOptimizationModule),
    forwardRef(() => ForecastingModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => BudgetsModule),
    forwardRef(() => ComplianceAdvancedModule),
    forwardRef(() => AiProcurementNegotiationModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [AutonomousProcurementController],
  providers: [AutonomousProcurementService],
  exports: [AutonomousProcurementService],
})
export class AutonomousProcurementModule {}