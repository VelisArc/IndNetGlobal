import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { I18nLocalizationService } from './i18n-localization.service';
import { I18nLocalizationController } from './i18n-localization.controller';
import { I18nLocalizationScheduler } from './i18n-localization.scheduler';
import {
  LocaleEntity,
  TranslationEntity,
  TranslationKeyEntity,
  TranslationNamespaceEntity,
  TranslationProjectEntity,
  LocaleTranslationEntity,
  TranslationMemoryEntity,
  GlossaryEntity,
  GlossaryTermEntity,
} from './entities/i18n.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      LocaleEntity,
      TranslationEntity,
      TranslationKeyEntity,
      TranslationNamespaceEntity,
      TranslationProjectEntity,
      LocaleTranslationEntity,
      TranslationMemoryEntity,
      GlossaryEntity,
      GlossaryTermEntity,
    ]),
  ],
  controllers: [I18nLocalizationController],
  providers: [
    I18nLocalizationService,
    I18nLocalizationScheduler,
  ],
  exports: [
    I18nLocalizationService,
  ],
})
export class I18nLocalizationPlatformModule {}