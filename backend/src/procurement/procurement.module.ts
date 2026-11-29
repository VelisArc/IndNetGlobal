import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';
import { Blueprint } from './entities/blueprint.entity';
import { BlueprintItem } from './entities/blueprint-item.entity';
import { BomItem } from './entities/bom-item.entity';
import { SupplierProductMatch } from './entities/supplier-product-match.entity';
import { QuoteRequest } from './entities/quote-request.entity';
import { Quote } from './entities/quote.entity';
import { QuoteLineItem } from './entities/quote-line-item.entity';
import { Approval } from './entities/approval.entity';
import { PurchaseOrder } from './entities/purchase-order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Shipment } from './entities/shipment.entity';
import { ShipmentItem } from './entities/shipment-item.entity';
import { Delivery } from './entities/delivery.entity';
import { ApprovalPolicy } from './entities/approval-policy.entity';
import { ApprovalStep } from './entities/approval-step.entity';
import { Budget } from './entities/budget.entity';
import { CostCenter } from './entities/cost-center.entity';
import { SupplierBlacklist } from './entities/supplier-blacklist.entity';
import { RateContract } from './entities/rate-contract.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { Organization } from '../iam/entities/organization.entity';
import { AuditModule } from '../audit/audit.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    AuditModule,
    PublicProfileModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Blueprint,
      BlueprintItem,
      BomItem,
      SupplierProductMatch,
      QuoteRequest,
      Quote,
      QuoteLineItem,
      Approval,
      ApprovalPolicy,
      ApprovalStep,
      PurchaseOrder,
      OrderItem,
      Shipment,
      ShipmentItem,
      Delivery,
      Budget,
      CostCenter,
      SupplierProfile,
      SupplierBlacklist,
      RateContract,
      Inquiry,
      Organization,
    ]),
  ],
  controllers: [ProcurementController],
  providers: [ProcurementService],
  exports: [ProcurementService],
})
export class ProcurementModule {}
