import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RiskManagementService } from './risk-management.service';
import { RiskManagementController } from './risk-management.controller';
import {
  Risk,
  RiskMitigation,
  RiskReview,
  RiskIncident,
  RiskHeatMap,
  RiskAppetite,
  BusinessContinuityPlan,
  ThirdPartyRisk,
} from './entities/risk.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ProcurementModule } from '../procurement/procurement.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Risk,
      RiskMitigation,
      RiskReview,
      RiskIncident,
      RiskHeatMap,
      RiskAppetite,
      BusinessContinuityPlan,
      ThirdPartyRisk,
      Organization,
      User,
      SupplierProfile,
      Product,
      PurchaseOrder,
    ]),
    AuditModule,
    NotificationsModule,
    PublicProfileModule,
    CatalogModule,
    ProcurementModule,
  ],
  controllers: [RiskManagementController],
  providers: [RiskManagementService],
  exports: [RiskManagementService],
})
export class RiskManagementModule {}