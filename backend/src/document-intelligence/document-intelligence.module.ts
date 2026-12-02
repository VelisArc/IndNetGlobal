import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';

import { DocumentIntelligenceService } from './document-intelligence.service';
import { DocumentIntelligenceController } from './document-intelligence.controller';
import { Document } from './entities/document-processing.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, Organization, User]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    MulterModule.register({
      storage: diskStorage({
        destination: (req, file, cb) => {
          cb(null, process.env.DOCUMENT_TEMP_DIR || '/tmp/document-uploads');
        },
        filename: (req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, `${uniqueSuffix}-${file.originalname}`);
        },
      }),
      limits: {
        fileSize: parseInt(process.env.DOCUMENT_MAX_FILE_SIZE || '52428800'),
        files: 50,
        fieldSize: parseInt(process.env.DOCUMENT_MAX_FIELD_SIZE || '10485760'),
        fields: 100,
      },
    }),
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => StorageModule),
  ],
  controllers: [DocumentIntelligenceController],
  providers: [DocumentIntelligenceService],
  exports: [DocumentIntelligenceService],
})
export class DocumentIntelligenceModule {}
