import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { BankStatement } from './entities/bank-statement.entity';
import { BankTransaction } from './entities/bank-transaction.entity';
import { ReconciliationRule } from './entities/reconciliation-rule.entity';
import { ReconciliationMatch } from './entities/reconciliation-match.entity';
import { ReconciliationSession } from './entities/reconciliation-session.entity';
import { BankReconciliationController } from './bank-reconciliation.controller';
import { BankReconciliationService } from './bank-reconciliation.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      BankStatement,
      BankTransaction,
      ReconciliationRule,
      ReconciliationMatch,
      ReconciliationSession,
    ]),
  ],
  controllers: [BankReconciliationController],
  providers: [BankReconciliationService],
  exports: [BankReconciliationService],
})
export class BankReconciliationModule {}
