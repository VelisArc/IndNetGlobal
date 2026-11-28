import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { I18nService } from './i18n.service';
import { I18nController } from './i18n.controller';
import { LanguageEntity } from './entities/language.entity';
import { TranslationEntity } from './entities/translation.entity';
import { LocalePreferenceEntity } from './entities/locale-preference.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([LanguageEntity, TranslationEntity, LocalePreferenceEntity])],
  controllers: [I18nController],
  providers: [I18nService],
  exports: [I18nService],
})
export class I18nModule {}
