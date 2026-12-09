import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { FinancialManagementService } from './services/financial-management.service';
import { FinancialManagementController } from './controllers/financial-management.controller';
import {
  FMChartOfAccount,
  FMJournalEntry,
  FMJournalEntryLine,
  FMInvoice,
  FMBill,
  FMPayment,
  FMInvoiceCreditNote,
  FMTaxCode,
  FMTaxReturn,
  FMBudget,
  FMFinancialReport,
} from './entities/financial-management.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      FMChartOfAccount,
      FMJournalEntry,
      FMJournalEntryLine,
      FMInvoice,
      FMBill,
      FMPayment,
      FMInvoiceCreditNote,
      FMTaxCode,
      FMTaxReturn,
      FMBudget,
      FMFinancialReport,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [FinancialManagementService],
  controllers: [FinancialManagementController],
  exports: [FinancialManagementService],
})
export class FinancialManagementModule {}
