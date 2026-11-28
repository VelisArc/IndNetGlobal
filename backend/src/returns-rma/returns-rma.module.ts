import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReturnsRmaService } from './returns-rma.service';
import { ReturnsRmaController } from './returns-rma.controller';
import {
  RMA,
  RMALine,
  RMAInspection,
  RMAShipment,
  RMACredit,
  Warranty,
  Recall,
} from './entities/rma.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../procurement/entities/shipment.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { Invoice } from '../payment/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { WmsModule } from '../wms/wms.module';
import { PaymentModule } from '../payment/payment.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RMA,
      RMALine,
      RMAInspection,
      RMAShipment,
      RMACredit,
      Warranty,
      Recall,
      Organization,
      User,
      Product,
      SupplierProfile,
      PurchaseOrder,
      Shipment,
      Warehouse,
      Invoice,
    ]),
    AuditModule,
    NotificationsModule,
    ProcurementModule,
    WmsModule,
    PaymentModule,
    CatalogModule,
    PublicProfileModule,
  ],
  controllers: [ReturnsRmaController],
  providers: [ReturnsRmaService],
  exports: [ReturnsRmaService],
})
export class ReturnsRmaModule {}