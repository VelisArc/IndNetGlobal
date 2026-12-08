import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { BillingService } from './services/billing.service';
import { BillingController } from './controllers/billing.controller';

import {
  TenantEntity,
  PlanEntity,
  SubscriptionEntity,
  InvoiceEntity,
  PaymentEntity,
  UsageRecordEntity,
  CreditEntity,
  WebhookEntity,
  DunningPolicyEntity,
} from './entities/billing.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentModule } from '../payment/payment.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      TenantEntity,
      PlanEntity,
      SubscriptionEntity,
      InvoiceEntity,
      PaymentEntity,
      UsageRecordEntity,
      CreditEntity,
      WebhookEntity,
      DunningPolicyEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    PaymentModule,
    SubscriptionModule,
  ],
  controllers: [BillingController],
  providers: [BillingService],
  exports: [
    BillingService,
    TypeOrmModule,
  ],
})
export class MultiTenantBillingPlatformModule {}