import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { LLMEntities } from './entities/llm-orchestration.entity';
import { LLMOrchestrationService } from './llm-orchestration.service';
import { LLMOrchestrationController } from './llm-orchestration.controller';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(LLMEntities),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    ActivityModule,
    IamModule,
  ],
  controllers: [LLMOrchestrationController],
  providers: [LLMOrchestrationService],
  exports: [LLMOrchestrationService, TypeOrmModule],
})
export class LLMOrchestrationModule {}