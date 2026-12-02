import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AdvancedSpendIntelligenceService } from './services/advanced-spend-intelligence.service';
import { AdvancedSpendIntelligenceController } from './controllers/advanced-spend-intelligence.controller';
import { SpendIntelligenceAnalysis } from './entities/spend-intelligence.entity';
import { SpendIntelligenceInsight } from './entities/spend-intelligence.entity';
import { SpendIntelligenceModel } from './entities/spend-intelligence.entity';
import { SpendIntelligencePrediction } from './entities/spend-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../procurement/entities/purchase-order-item.entity';
import { Invoice } from '../accounts-payable/entities/invoice.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AiModule } from '../ai/ai.module';
import { AccountsPayableModule } from '../accounts-payable/accounts-payable.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SpendIntelligenceAnalysis,
      SpendIntelligenceInsight,
      SpendIntelligenceModel,
      SpendIntelligencePrediction,
      Organization,
      User,
      Supplier,
      Product,
      PurchaseOrder,
      PurchaseOrderItem,
      Invoice,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => CatalogModule),
    forwardRef(() => AiModule),
    forwardRef(() => AccountsPayableModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [AdvancedSpendIntelligenceController],
  providers: [AdvancedSpendIntelligenceService],
  exports: [AdvancedSpendIntelligenceService],
})
export class AdvancedSpendIntelligenceModule {}