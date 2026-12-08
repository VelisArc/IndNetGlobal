import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { IntelligentDocumentService } from './services/intelligent-document.service';
import { IntelligentDocumentController } from './controllers/intelligent-document.controller';

import {
  DocumentEntity,
  DocumentProcessingJobEntity,
  DocumentAnnotationEntity,
  DocumentVersionEntity,
  ExtractionModelEntity,
  ProcessingPipelineEntity,
  DocumentBatchEntity,
} from './entities/intelligent-document.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { IntelligentDocumentProcessingModule } from '../intelligent-document-processing/intelligent-document-processing.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      DocumentEntity,
      DocumentProcessingJobEntity,
      DocumentAnnotationEntity,
      DocumentVersionEntity,
      ExtractionModelEntity,
      ProcessingPipelineEntity,
      DocumentBatchEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    AiMlPlatformModule,
    IntelligentDocumentProcessingModule,
  ],
  controllers: [IntelligentDocumentController],
  providers: [IntelligentDocumentService],
  exports: [
    IntelligentDocumentService,
    TypeOrmModule,
  ],
})
export class IntelligentDocumentPipelineModule {}