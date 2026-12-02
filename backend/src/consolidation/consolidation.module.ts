import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ConsolidationElimination,
  ConsolidationEntity,
  ConsolidationFxRate,
  ConsolidationIntercompanyTransaction,
  ConsolidationRun,
  ConsolidationTrialBalance,
  ConsolidationTrialBalanceLine,
} from './entities';
import { ConsolidationController } from './consolidation.controller';
import { ConsolidationService } from './consolidation.service';

/**
 * Financial consolidation & intercompany accounting: entity hierarchy,
 * period trial balances, IC matching, FX translation, eliminations and
 * immutable consolidated statement snapshots.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ConsolidationEntity,
      ConsolidationTrialBalance,
      ConsolidationTrialBalanceLine,
      ConsolidationIntercompanyTransaction,
      ConsolidationFxRate,
      ConsolidationRun,
      ConsolidationElimination,
    ]),
  ],
  controllers: [ConsolidationController],
  providers: [ConsolidationService],
  exports: [ConsolidationService],
})
export class ConsolidationModule {}
