import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  ConsentRecord,
  DataExportRecord,
  DataSubjectRequest,
} from './entities/gdpr-entities';
import { GdprService } from './services/gdpr.service';
import { GdprController } from './gdpr.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([DataSubjectRequest, ConsentRecord, DataExportRecord]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [GdprService],
  controllers: [GdprController],
  exports: [GdprService],
})
export class GdprModule {}
