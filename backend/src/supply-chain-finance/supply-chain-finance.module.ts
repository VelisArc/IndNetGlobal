import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  InvoiceFactoring,
  FactoringRepayment,
  FactoringDocument,
  DynamicDiscounting,
  SupplyChainFinanceProgram,
  ProgramSupplier,
  ProgramFunder,
  CreditInsurance,
  PayablesFinance,
} from './entities/invoice-factoring.entity';
import { SupplyChainFinanceService } from './services/supply-chain-finance.service';
import { SupplyChainFinanceController } from './supply-chain-finance.controller';
import { Organization } from '../iam/entities/organization.entity';
import { Invoice } from '../financial/entities/invoice.entity';
import { FinancialModule } from '../financial/financial.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InvoiceFactoring,
      FactoringRepayment,
      FactoringDocument,
      DynamicDiscounting,
      SupplyChainFinanceProgram,
      ProgramSupplier,
      ProgramFunder,
      CreditInsurance,
      PayablesFinance,
      Organization,
      Invoice,
    ]),
    EventEmitterModule,
    FinancialModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [SupplyChainFinanceController],
  providers: [SupplyChainFinanceService],
  exports: [SupplyChainFinanceService],
})
export class SupplyChainFinanceModule {}