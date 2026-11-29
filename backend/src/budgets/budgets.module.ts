import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { Invoice } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { BudgetSnapshot, SpendBudget } from './entities/spend-budget.entity';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    TypeOrmModule.forFeature([SpendBudget, BudgetSnapshot, PurchaseOrder, Invoice]),
  ],
  controllers: [BudgetsController],
  providers: [BudgetsService],
  exports: [BudgetsService],
})
export class BudgetsModule {}