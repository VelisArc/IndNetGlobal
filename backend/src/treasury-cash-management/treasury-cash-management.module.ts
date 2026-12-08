import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';

import {
  TCMBankAccount,
  TCMTransaction,
  TCMCashForecast,
  TCMCashPosition,
  TCMInvestment,
  TCMPortfolio,
  TCMHedge,
  TCMBankRelationship,
  TCMRiskLimit,
  TCMLiquidityManagement,
  TCMRegulatoryReporting,
} from './entities';

import { TreasuryCashManagementService } from './treasury-cash-management.service';
import { TreasuryCashManagementController } from './treasury-cash-management.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TCMBankAccount,
      TCMTransaction,
      TCMCashForecast,
      TCMCashPosition,
      TCMInvestment,
      TCMPortfolio,
      TCMHedge,
      TCMBankRelationship,
      TCMRiskLimit,
      TCMLiquidityManagement,
      TCMRegulatoryReporting,
      SupplierProfile,
      PurchaseOrder,
      TaxInvoice,
    ]),
    HttpModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AuthModule,
    ProcurementModule,
    ComplianceModule,
  ],
  controllers: [TreasuryCashManagementController],
  providers: [TreasuryCashManagementService],
  exports: [TreasuryCashManagementService],
})
export class TreasuryCashManagementModule {}