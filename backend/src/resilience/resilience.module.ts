import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

import {
  BcDrill,
  BcIncident,
  BcPlan,
  BcProcess,
  BcRisk,
} from './entities/resilience.entity';
import { ResilienceController } from './resilience.controller';
import { ResilienceService } from './resilience.service';

/**
 * Business continuity management: process impact analysis, scored risks,
 * recovery plans, rehearsal drills and real incident response.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([BcProcess, BcRisk, BcPlan, BcDrill, BcIncident]),
  ],
  controllers: [ResilienceController],
  providers: [ResilienceService],
  exports: [ResilienceService],
})
export class ResilienceModule {}
