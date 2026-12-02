import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { BNEntities } from './entities/business-network.entity';
import { BusinessNetworkService } from './business-network.service';
import { BusinessNetworkController } from './business-network.controller';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { IamModule } from '../iam/iam.module';
import { LLMOrchestrationModule } from '../llm-orchestration/llm-orchestration.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(BNEntities),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuthModule,
    AuditModule,
    NotificationsModule,
    ActivityModule,
    IamModule,
    LLMOrchestrationModule,
  ],
  controllers: [BusinessNetworkController],
  providers: [BusinessNetworkService],
  exports: [BusinessNetworkService, TypeOrmModule],
})
export class BusinessNetworkModule {}