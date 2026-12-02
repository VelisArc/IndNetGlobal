import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import {
  AdvancedDocumentIntelligence,
  DocumentProcessingJob,
  DocumentModel,
  DocumentExtraction,
  DocumentClassification,
  DocumentValidation,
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

import { AdvancedDocumentIntelligenceService } from './services/advanced-document-intelligence.service';
import { AdvancedDocumentIntelligenceController } from './advanced-document-intelligence.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdvancedDocumentIntelligence,
      DocumentProcessingJob,
      DocumentModel,
      DocumentExtraction,
      DocumentClassification,
      DocumentValidation,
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
  controllers: [AdvancedDocumentIntelligenceController],
  providers: [AdvancedDocumentIntelligenceService],
  exports: [AdvancedDocumentIntelligenceService],
})
export class AdvancedDocumentIntelligenceModule {}