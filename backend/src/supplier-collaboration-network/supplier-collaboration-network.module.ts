import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { SupplierCollaborationService } from './services/supplier-collaboration.service';
import { SupplierCollaborationController } from './controllers/supplier-collaboration.controller';
import { SupplierCollaboration } from './entities/supplier-collaboration.entity';
import { SupplierCollaborationActivity } from './entities/supplier-collaboration.entity';
import { SupplierCollaborationIdea } from './entities/supplier-collaboration.entity';
import { SupplierCollaborationPortalAccess } from './entities/supplier-collaboration.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Supplier } from '../supplier-lifecycle-management/entities/supplier.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { ContractManagementModule } from '../contract-management/contract-management.module';
import { AiModule } from '../ai/ai.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierCollaboration,
      SupplierCollaborationActivity,
      SupplierCollaborationIdea,
      SupplierCollaborationPortalAccess,
      Organization,
      User,
      Supplier,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => ContractManagementModule),
    forwardRef(() => AiModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [SupplierCollaborationController],
  providers: [SupplierCollaborationService],
  exports: [SupplierCollaborationService],
})
export class SupplierCollaborationNetworkModule {}