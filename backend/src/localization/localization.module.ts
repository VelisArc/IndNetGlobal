import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Locale,
  TranslationKey,
  Translation,
  TranslationMemory,
  Glossary,
  GlossaryEntry,
  TranslationProject,
  TranslationTask,
  LocalizationFile,
  MachineTranslationJob,
  QualityRule,
  LocalizationAnalytics,
} from './entities/localization.entity';
import { LocalizationService } from './services/localization.service';
import { LocalizationController } from './controllers/localization.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Locale,
      TranslationKey,
      Translation,
      TranslationMemory,
      Glossary,
      GlossaryEntry,
      TranslationProject,
      TranslationTask,
      LocalizationFile,
      MachineTranslationJob,
      QualityRule,
      LocalizationAnalytics,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
    IamModule,
  ],
  controllers: [LocalizationController],
  providers: [LocalizationService],
  exports: [LocalizationService],
})
export class LocalizationModule {}