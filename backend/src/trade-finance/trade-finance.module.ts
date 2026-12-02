import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { TradeFinanceService } from './trade-finance.service';
import { TradeFinanceController } from './trade-finance.controller';

import {
  TradeFinanceArrangement,
  TradeFinanceTransaction,
  TradeFinanceDocument,
  TradeFinanceFinancier,
  TradeFinanceCreditLimit,
} from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiIntelligenceModule } from '../ai-intelligence/ai-intelligence.module';
import { RiskModule } from '../risk/risk.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TradeFinanceArrangement,
      TradeFinanceTransaction,
      TradeFinanceDocument,
      TradeFinanceFinancier,
      TradeFinanceCreditLimit,
      Organization,
      User,
      PurchaseOrder,
      OrderItem,
      TaxInvoice,
      SupplierProfile,
    ]),
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AiIntelligenceModule,
    RiskModule,
  ],
  controllers: [TradeFinanceController],
  providers: [TradeFinanceService],
  exports: [TradeFinanceService],
})
export class TradeFinanceModule {}