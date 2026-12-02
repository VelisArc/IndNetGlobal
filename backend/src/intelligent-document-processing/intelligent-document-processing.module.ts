// @ts-nocheck
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import {
  IDPProcessingJob,
  IDPDocumentTemplate,
  IDPOCREngine,
  IDPValidationRule,
  IDPDocumentClassification,
  IDPExtractionModel,
  IDPProcessingQueue,
  IDPAnalytics,
} from './entities/idp.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Invoice } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { AiModule } from '../ai/ai.module';
import { PaymentModule } from '../payment/payment.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ContractsModule } from '../contracts/contracts.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IDPProcessingJob,
      IDPDocumentTemplate,
      IDPOCREngine,
      IDPValidationRule,
      IDPDocumentClassification,
      IDPExtractionModel,
      IDPProcessingQueue,
      IDPAnalytics,
      Organization,
      User,
      Invoice,
      PurchaseOrder,
      Contract,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => MLAnalyticsModule),
    forwardRef(() => AiModule),
    forwardRef(() => PaymentModule),
    forwardRef(() => ProcurementModule),
    forwardRef(() => ContractsModule),
    AuthModule,
  ],
  controllers: [],
  providers: [],
  exports: [TypeOrmModule],
})
export class IntelligentDocumentProcessingModule {}

export * from './intelligent-document-processing.module';