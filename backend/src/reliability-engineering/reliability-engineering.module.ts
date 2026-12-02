import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReliabilityEngineeringController } from './reliability-engineering.controller';
import { ReliabilityEngineeringService } from './reliability-engineering.service';
import { Slo } from './entities/slo.entity';
import { IncidentPostmortem } from './entities/incident-postmortem.entity';
import { Runbook } from './entities/runbook.entity';
import { RunbookExecution } from './entities/runbook-execution.entity';
import { ErrorBudgetPolicy } from './entities/error-budget-policy.entity';
import { AuditModule } from '../audit/audit.module';
import { DomainEventsModule } from '../events/domain-events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Slo,
      IncidentPostmortem,
      Runbook,
      RunbookExecution,
      ErrorBudgetPolicy,
    ]),
    AuditModule,
    DomainEventsModule,
  ],
  controllers: [ReliabilityEngineeringController],
  providers: [ReliabilityEngineeringService],
  exports: [ReliabilityEngineeringService],
})
export class ReliabilityEngineeringModule {}