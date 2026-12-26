import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { OwnerCapabilitiesController } from './owner-capabilities.controller';
import { OwnerCapabilitiesService } from './owner-capabilities.service';
import { OwnerActionCenterService } from './owner-action-center.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Team } from '../iam/entities/team.entity';
import { OrganizationConnection } from '../iam/entities/organization-connection.entity';
import { Session } from '../auth/entities/session.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { SearchSynonym } from '../search/entities/search.entity';
import {
  Inquiry,
  Subscription,
} from '../subscription/entities/subscription.entity';
import { SubscriptionPlan } from '../subscription/entities/subscription-plan.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { Invoice, PaymentTransaction } from '../payment/entities';
import { Document } from '../document/entities';
import { InventoryItem } from '../inventory/entities';
import { GeoListing } from '../geo/entities';
import { AuditModule } from '../audit/audit.module';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { AuthModule } from '../auth/auth.module';
import { Invitation } from '../auth/entities/invitation.entity';
import { AccountDeletionRequest } from '../auth/entities/account-deletion-request.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { MetricsModule } from '../observability/metrics.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ChatReport } from '../chat/entities';
import { NotificationDeliveryLog } from '../notifications/entities/notification-delivery-log.entity';
import { PlatformBroadcast } from './entities/platform-broadcast.entity';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    MetricsModule,
    NotificationsModule,
    SearchModule,
    DiscoveryModule,
    TypeOrmModule.forFeature([
      User,
      Organization,
      Team,
      OrganizationConnection,
      Session,
      AuditLog,
      SearchSynonym,
      Subscription,
      Inquiry,
      SubscriptionPlan,
      Product,
      PurchaseOrder,
      Quote,
      Shipment,
      Invoice,
      PaymentTransaction,
      Document,
      InventoryItem,
      GeoListing,
      CompanyProfile,
      Invitation,
      AccountDeletionRequest,
      Notification,
      ChatReport,
      NotificationDeliveryLog,
      PlatformBroadcast,
    ]),
  ],
  controllers: [AdminController, OwnerCapabilitiesController],
  providers: [AdminService, OwnerCapabilitiesService, OwnerActionCenterService],
  exports: [AdminService],
})
export class AdminModule {}
