import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { PortalAccessLog } from './entities/portal.entity';
import { PortalAsn } from './entities/portal.entity';
import { PortalInvite } from './entities/portal.entity';
import { PortalInvoiceSubmission } from './entities/portal.entity';
import { PortalMessage } from './entities/portal.entity';
import { PortalController } from './portal.controller';
import { PortalPublicController } from './portal-public.controller';
import { PortalService } from './portal.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PortalInvite,
      PortalAccessLog,
      PortalAsn,
      PortalInvoiceSubmission,
      PortalMessage,
      PurchaseOrder,
    ]),
  ],
  controllers: [PortalController, PortalPublicController],
  providers: [PortalService],
  exports: [PortalService],
})
export class PortalModule {}