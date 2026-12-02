import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import {
  PcardCard,
  PcardPolicyRule,
  PcardProgram,
  PcardReconciliation,
  PcardStatement,
  PcardTransaction,
  PcardViolation,
} from './entities/pcard.entity';
import { PcardController } from './pcard.controller';
import { PcardService } from './pcard.service';

/**
 * Procurement Card (P-Card) ecosystem: programs, cards, policy engine,
 * transaction feed import, statements, maverick-spend reconciliation and
 * spend analytics. All state is strictly tenant-scoped.
 */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      PcardProgram,
      PcardCard,
      PcardPolicyRule,
      PcardTransaction,
      PcardViolation,
      PcardStatement,
      PcardReconciliation,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [PcardController],
  providers: [PcardService],
  exports: [PcardService],
})
export class PcardModule {}
