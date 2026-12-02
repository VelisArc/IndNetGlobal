import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AiIntelligenceService } from './ai-intelligence.service';
import { AiIntelligenceController } from './ai-intelligence.controller';
import { RagEngineService } from './services/rag-engine.service';
import { FineTuningEngineService } from './services/finetuning-engine.service';
import { AiModel, AiPrediction, AiAnomaly, AiRecommendation } from './entities';

import { AuthModule } from '../auth/auth.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Document } from '../document/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { VectorSearchModule } from '../vector-search/vector-search.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiModel, AiPrediction, AiAnomaly, AiRecommendation, Organization, User, Document]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => VectorSearchModule),
  ],
  controllers: [AiIntelligenceController],
  providers: [
    AiIntelligenceService,
    RagEngineService,
    FineTuningEngineService,
  ],
  exports: [
    AiIntelligenceService,
    RagEngineService,
    FineTuningEngineService,
  ],
})
export class AiIntelligenceModule {}