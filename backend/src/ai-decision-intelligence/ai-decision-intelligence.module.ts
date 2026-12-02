import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AiDecisionIntelligenceService } from './ai-decision-intelligence.service';
import { AiDecisionIntelligenceController } from './ai-decision-intelligence.controller';
import {
  DecisionModel,
  DecisionContext,
  DecisionOutcome,
  IntelligenceInsight,
  ScenarioSimulation,
  OptimizationJob,
  CrossModuleSignal,
  DecisionAuditLog,
} from './entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { DecisionMathUtil } from './decision-math.util';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DecisionModel,
      DecisionContext,
      DecisionOutcome,
      IntelligenceInsight,
      ScenarioSimulation,
      OptimizationJob,
      CrossModuleSignal,
      DecisionAuditLog,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuditModule,
    NotificationsModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
  ],
  controllers: [AiDecisionIntelligenceController],
  providers: [AiDecisionIntelligenceService, DecisionMathUtil],
  exports: [AiDecisionIntelligenceService, DecisionMathUtil],
})
export class AiDecisionIntelligenceModule {}