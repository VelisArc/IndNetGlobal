import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { GCIEntities } from './entities/generative-contract-intelligence.entity';
import { GenerativeContractIntelligenceService } from './generative-contract-intelligence.service';
import { GenerativeContractIntelligenceController } from './generative-contract-intelligence.controller';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { IamModule } from '../iam/iam.module';
import { LLMOrchestrationModule } from '../llm-orchestration/llm-orchestration.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(GCIEntities),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    ActivityModule,
    IamModule,
    LLMOrchestrationModule,
  ],
  controllers: [GenerativeContractIntelligenceController],
  providers: [GenerativeContractIntelligenceService],
  exports: [GenerativeContractIntelligenceService, TypeOrmModule],
})
export class GenerativeContractIntelligenceModule {}