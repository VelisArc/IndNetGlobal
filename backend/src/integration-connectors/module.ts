import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Shipment } from '../shipment/entities/shipment.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CrmContact as Contact } from '../crm/entities/crm-contact.entity';
import { CrmLead as Lead } from '../crm/entities/crm-lead.entity';
import { CrmOpportunity as Opportunity } from '../crm/entities/crm-opportunity.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import {
  IntegrationConnector,
  SyncRun,
  IntegrationTemplate,
  IntegrationMapping,
  IntegrationSyncLog,
  IntegrationWebhook,
} from './entities';
import { IntegrationConnectorsService } from './service';
import { IntegrationConnectorsController } from './controller';
import { ProviderRegistry } from './providers/provider.registry';
import { ShopifyAdapter } from './providers/shopify.adapter';
import { SapAdapter } from './providers/sap.adapter';
import { NetSuiteAdapter } from './providers/netsuite.adapter';
import { SalesforceAdapter } from './providers/salesforce.adapter';
import { HubSpotAdapter } from './providers/hubspot.adapter';
import { QuickBooksAdapter } from './providers/quickbooks.adapter';
import { ShiprocketAdapter } from './providers/shiprocket.adapter';
import { RazorpayAdapter } from './providers/razorpay.adapter';
import { StripeAdapter } from './providers/stripe.adapter';
import { CustomAdapter } from './providers/custom.adapter';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule,
    TypeOrmModule.forFeature([
      IntegrationConnector,
      SyncRun,
      IntegrationTemplate,
      IntegrationMapping,
      IntegrationSyncLog,
      IntegrationWebhook,
      Organization,
      User,
      Product,
      Category,
      PurchaseOrder,
      OrderItem,
      TaxInvoice,
      InventoryItem,
      Warehouse,
      Shipment,
      SupplierProfile,
      Contact,
      Lead,
      Opportunity,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
  ],
  controllers: [IntegrationConnectorsController],
  providers: [
    IntegrationConnectorsService,
    ProviderRegistry,
    ShopifyAdapter,
    SapAdapter,
    NetSuiteAdapter,
    SalesforceAdapter,
    HubSpotAdapter,
    QuickBooksAdapter,
    ShiprocketAdapter,
    RazorpayAdapter,
    StripeAdapter,
    CustomAdapter,
  ],
  exports: [IntegrationConnectorsService, ProviderRegistry],
})
export class IntegrationConnectorsModule {}