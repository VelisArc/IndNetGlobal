import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ReconciliationMatch } from './entities/reconciliation-match.entity';
import { ReconciliationJob } from './entities/reconciliation-job.entity';
import { ReconciliationRule } from './entities/reconciliation-rule.entity';
import { ReconciliationResult } from './entities/reconciliation-result.entity';
import { AutomatedReconciliationController } from './automated-reconciliation.controller';
import { AutomatedReconciliationExpandedController } from './controller-expanded';
import { AutomatedReconciliationService } from './automated-reconciliation.service';
import { ReconciliationEngineService } from './services/reconciliation-engine.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ReconciliationMatch,
      ReconciliationJob,
      ReconciliationRule,
      ReconciliationResult,
    ]),
  ],
  controllers: [
    AutomatedReconciliationController,
    AutomatedReconciliationExpandedController,
  ],
  providers: [AutomatedReconciliationService, ReconciliationEngineService],
  exports: [
    AutomatedReconciliationService,
    ReconciliationEngineService,
    TypeOrmModule.forFeature([
      ReconciliationJob,
      ReconciliationRule,
      ReconciliationResult,
    ]),
  ],
})
export class AutomatedReconciliationModule {}
