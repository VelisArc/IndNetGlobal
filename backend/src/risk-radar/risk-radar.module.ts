import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { RiskRadarService } from './risk-radar.service';
import { RiskRadarController } from './risk-radar.controller';
import { RiskRadarMathUtil } from './risk-radar-math.util';
import { RiskRadarRisk } from './entities/risk.entity';
import { RiskRadarIndicator } from './entities/risk-indicator.entity';
import { RiskRadarAssessment } from './entities/risk-assessment.entity';
import { RiskMitigationAction, RiskWatchlist, RiskWatchlistItem } from './entities/risk-management.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { AiDecisionIntelligenceModule } from '../ai-decision-intelligence/ai-decision-intelligence.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([RiskRadarRisk, RiskRadarIndicator, RiskRadarAssessment, RiskWatchlist, RiskWatchlistItem, RiskMitigationAction, Organization, User]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuditModule,
    NotificationsModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => AiDecisionIntelligenceModule),
  ],
  controllers: [RiskRadarController],
  providers: [RiskRadarService, RiskRadarMathUtil],
  exports: [RiskRadarService, RiskRadarMathUtil],
})
export class RiskRadarModule {}
