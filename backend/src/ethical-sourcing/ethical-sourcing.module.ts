import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import {
  EthicsAcknowledgement,
  EthicsAssessment,
  EthicsAudit,
  EthicsCode,
  EthicsFinding,
} from './entities';
import { EthicalSourcingController } from './ethical-sourcing.controller';
import { EthicalSourcingService } from './ethical-sourcing.service';

/**
 * Supplier Code of Conduct, acknowledgement, assessment, finding and audit
 * lifecycle. Every row is tenant scoped and every state change is audited.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      EthicsCode,
      EthicsAcknowledgement,
      EthicsAssessment,
      EthicsFinding,
      EthicsAudit,
    ]),
    AuditModule,
  ],
  controllers: [EthicalSourcingController],
  providers: [EthicalSourcingService],
  exports: [EthicalSourcingService],
})
export class EthicalSourcingModule {}
