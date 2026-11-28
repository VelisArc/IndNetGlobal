import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  SupplierPortalUser,
  SupplierPortalSession,
  SupplierPortalInvitation,
  SupplierPortalNotification,
  SupplierPortalDocument,
  SupplierPortalOrder,
  SupplierPortalOrderLine,
  SupplierPortalPerformance,
  SupplierPortalOpportunity,
} from './entities';
import { SupplierPortalService } from './services/supplier-portal.service';
import { SupplierPortalController } from './controllers/supplier-portal.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentModule } from '../document/document.module';
import { SrmModule } from '../srm/srm.module';
import { Supplier } from '../srm/entities/supplier.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierPortalUser,
      SupplierPortalSession,
      SupplierPortalInvitation,
      SupplierPortalNotification,
      SupplierPortalDocument,
      SupplierPortalOrder,
      SupplierPortalOrderLine,
      SupplierPortalPerformance,
      SupplierPortalOpportunity,
      Supplier,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    NotificationsModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    DocumentModule,
    SrmModule,
  ],
  controllers: [SupplierPortalController],
  providers: [SupplierPortalService],
  exports: [SupplierPortalService],
})
export class SupplierPortalModule {}
