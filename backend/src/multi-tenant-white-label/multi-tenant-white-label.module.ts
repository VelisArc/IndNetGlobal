import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from '../multi-tenancy/entities/tenant.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { TenantIntegration } from './entities/tenant-integration.entity';
import { MultiTenantWhiteLabelService } from './multi-tenant-white-label.service';
import { MultiTenantWhiteLabelController } from './multi-tenant-white-label.controller';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';
import { MultiTenancyModule } from '../multi-tenancy/multi-tenancy.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tenant,
      TenantTheme,
      TenantIntegration,
    ]),
    IamModule,
    NotificationsModule,
    DocumentModule,
    AuditModule,
    MultiTenancyModule,
  ],
  controllers: [MultiTenantWhiteLabelController],
  providers: [MultiTenantWhiteLabelService],
  exports: [MultiTenantWhiteLabelService],
})
export class MultiTenantWhiteLabelModule {}
