import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from './entities/account.entity';
import { FinancialTransaction } from './entities/financial-transaction.entity';
import { JournalEntry } from './entities/journal-entry.entity';
import { Invoice } from './entities/invoice.entity';
import { InvoiceLine } from './entities/invoice-line.entity';
import { Payment } from './entities/payment.entity';
import { BankAccount } from './entities/bank-account.entity';
import { BankReconciliation } from './entities/bank-reconciliation.entity';
import { CreditNote } from './entities/credit-note.entity';
import { CreditNoteLine } from './entities/credit-note-line.entity';
import { TaxRate } from './entities/tax-rate.entity';
import { Budget } from './entities/budget.entity';
import { BudgetLine } from './entities/budget-line.entity';
import { Expense } from './entities/expense.entity';
import { ExpenseLine } from './entities/expense-line.entity';
import { AccountService } from './services/account.service';
import { JournalEntryService } from './services/journal-entry.service';
import { InvoiceService } from './services/invoice.service';
import { PaymentService } from './services/payment.service';
import { BankAccountService } from './services/bank-account.service';
import { BudgetService } from './services/budget.service';
import { TaxRateService } from './services/tax-rate.service';
import { FinancialController } from './financial.controller';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      FinancialTransaction,
      JournalEntry,
      Invoice,
      InvoiceLine,
      Payment,
      BankAccount,
      BankReconciliation,
      CreditNote,
      CreditNoteLine,
      TaxRate,
      Budget,
      BudgetLine,
      Expense,
      ExpenseLine,
    ]),
    IamModule,
    CatalogModule,
    ProcurementModule,
    InventoryModule,
    AuditModule,
    NotificationsModule,
    DocumentModule,
  ],
  controllers: [FinancialController],
  providers: [
    AccountService,
    JournalEntryService,
    InvoiceService,
    PaymentService,
    BankAccountService,
    BudgetService,
    TaxRateService,
  ],
  exports: [
    AccountService,
    JournalEntryService,
    InvoiceService,
    PaymentService,
    BankAccountService,
    BudgetService,
    TaxRateService,
  ],
})
export class FinancialModule {}