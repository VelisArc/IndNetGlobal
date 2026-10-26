import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { SearchSynonym } from '../search/entities/search.entity';
import {
  Inquiry,
  Subscription,
} from '../subscription/entities/subscription.entity';
import { SubscriptionPlan } from '../subscription/entities/subscription-plan.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { GeoListing } from '../geo/entities';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      User,
      Organization,
      AuditLog,
      SearchSynonym,
      Subscription,
      Inquiry,
      SubscriptionPlan,
      Product,
      PurchaseOrder,
      GeoListing,
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
