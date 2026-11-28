import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantFeature } from './entities/tenant-feature.entity';
import { TenantDomain } from './entities/tenant-domain.entity';
import { TenantUsage } from './entities/tenant-usage.entity';
import { TenantInvitation } from './entities/tenant-invitation.entity';
import { TenantBillingInvoiceEntity } from './entities/tenant-billing-invoice.entity';
import { MultiTenancyService } from './services/multi-tenancy.service';
import { TenantProvisioningService } from './services/tenant-provisioning.service';
import { TenantBillingService } from './services/tenant-billing.service';
import { MultiTenancyController } from './controllers/multi-tenancy.controller';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { Subscription } from '../subscription/entities/subscription.entity';
import { TenantOwnershipGuard } from './guards/tenant-ownership.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tenant,
      TenantFeature,
      TenantDomain,
      TenantUsage,
      TenantInvitation,
      TenantBillingInvoiceEntity,
      Subscription,
    ]),
    IamModule,
    AuditModule,
    NotificationsModule,
    SubscriptionModule,
  ],
  controllers: [MultiTenancyController],
  providers: [
    MultiTenancyService,
    TenantProvisioningService,
    TenantBillingService,
    TenantOwnershipGuard,
  ],
  exports: [
    MultiTenancyService,
    TenantProvisioningService,
    TenantBillingService,
    TenantOwnershipGuard,
  ],
})
export class MultiTenancyModule {}
