import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { VendorPortalUser } from './entities/vendor-portal-user.entity';
import { VendorPortalInvoice } from './entities/vendor-portal-invoice.entity';
import { VendorPortalPoAck } from './entities/vendor-portal-po-ack.entity';
import { VendorCatalogUpdateRequest } from './entities/vendor-catalog-update.entity';
import { VendorPortalController } from './vendor-portal.controller';
import { VendorPortalService } from './vendor-portal.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      VendorPortalUser,
      VendorPortalInvoice,
      VendorPortalPoAck,
      VendorCatalogUpdateRequest,
      PurchaseOrder,
    ]),
  ],
  controllers: [VendorPortalController],
  providers: [VendorPortalService],
  exports: [VendorPortalService],
})
export class VendorPortalModule {}
