import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { User } from '../iam/entities/user.entity';
import { ExpenseClaim, ExpenseItem, ExpensePolicy } from './entities/expense.entity';
import { ExpenseCategory } from './entities/expense-category.entity';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ExpensePolicy,
      ExpenseClaim,
      ExpenseItem,
      ExpenseCategory,
      User,
    ]),
  ],
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
