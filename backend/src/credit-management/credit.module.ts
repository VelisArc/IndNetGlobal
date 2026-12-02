import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CreditAccount,
  CreditHold,
  CreditPolicy,
  CreditReview,
  CreditTransaction,
} from './entities';
import { CreditController } from './credit.controller';
import { CreditService } from './credit.service';

/**
 * B2B credit control: organisation policy, per-customer credit accounts with
 * an append-only exposure ledger, manual/auto holds and limit reviews.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      CreditPolicy,
      CreditAccount,
      CreditHold,
      CreditReview,
      CreditTransaction,
    ]),
  ],
  controllers: [CreditController],
  providers: [CreditService],
  exports: [CreditService],
})
export class CreditManagementModule {}
