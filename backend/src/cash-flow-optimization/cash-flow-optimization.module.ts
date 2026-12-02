// @ts-nocheck
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import {
  CashFlowForecast,
  WorkingCapitalOptimization,
  PaymentSchedule,
  CashPosition,
  FinancingOptimization,
  CashFlowScenario,
} from './entities/cash-flow-optimization.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Invoice } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { PaymentModule } from '../payment/payment.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CashFlowForecast,
      WorkingCapitalOptimization,
      PaymentSchedule,
      CashPosition,
      FinancingOptimization,
      CashFlowScenario,
      Organization,
      User,
      Invoice,
      PurchaseOrder,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => MLAnalyticsModule),
    forwardRef(() => PaymentModule),
    AuthModule,
  ],
  controllers: [],
  providers: [],
  exports: [TypeOrmModule],
})
export class CashFlowOptimizationModule {}

export * from './cash-flow-optimization.module';