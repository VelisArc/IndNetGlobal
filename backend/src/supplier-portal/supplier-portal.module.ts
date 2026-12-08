import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  SupplierPortalUser,
  SupplierRFQ,
  SupplierQuote,
  SupplierOrderAcknowledgment,
  SupplierShipment,
  SupplierInvoice,
  SupplierPayment,
  SupplierDocument,
  SupplierPerformanceReview,
  SupplierPortalNotification,
  SupplierPortalAnalytics,
  SupplierPortalSettings,
} from './entities';

import { SupplierPortalService } from './supplier-portal.service';
import { SupplierPortalController } from './supplier-portal.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierPortalUser,
      SupplierRFQ,
      SupplierQuote,
      SupplierOrderAcknowledgment,
      SupplierShipment,
      SupplierInvoice,
      SupplierPayment,
      SupplierDocument,
      SupplierPerformanceReview,
      SupplierPortalNotification,
      SupplierPortalAnalytics,
      SupplierPortalSettings,
      Product,
      PurchaseOrder,
      TaxInvoice,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    PublicProfileModule,
    ProcurementModule,
    InventoryModule,
    ShipmentModule,
    ComplianceModule,
  ],
  controllers: [SupplierPortalController],
  providers: [SupplierPortalService],
  exports: [SupplierPortalService],
})
export class SupplierPortalModule {}