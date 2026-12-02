import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import {
  AiContentGeneration,
  ContentGenerationJob,
  ContentTemplate,
  ContentAsset,
  ContentReview,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { StorageModule } from '../storage/storage.module';
import { AiModule } from '../ai/ai.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';

import { AiContentGenerationService } from './ai-content-generation.service';
import { AiContentGenerationController } from './ai-content-generation.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiContentGeneration,
      ContentGenerationJob,
      ContentTemplate,
      ContentAsset,
      ContentReview,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => AiModule),
    forwardRef(() => StorageModule),
    forwardRef(() => WorkflowEngineModule),
  ],
  controllers: [AiContentGenerationController],
  providers: [AiContentGenerationService],
  exports: [AiContentGenerationService],
})
export class AiContentGenerationModule {}