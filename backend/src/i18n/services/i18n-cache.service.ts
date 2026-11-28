import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationEntity } from '../entities/translation.entity';
import { LanguageEntity } from '../entities/language.entity';

interface TranslationCache {
  [namespace: string]: {
    [key: string]: string;
  };
}

interface LanguageCache {
  [code: string]: LanguageEntity;
}

@Injectable()
export class I18nCacheService {
  private readonly logger = new Logger(I18nCacheService.name);
  private translationCache: Map<string, TranslationCache> = new Map();
  private languageCache: LanguageCache = {};
  private cacheVersion = 0;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  private lastRefresh = 0;

  constructor(
    @InjectRepository(TranslationEntity)
    private readonly translationRepo: Repository<TranslationEntity>,
    @InjectRepository(LanguageEntity)
    private readonly languageRepo: Repository<LanguageEntity>,
  ) {}

  async getTranslations(languageCode: string, namespace: string): Promise<Record<string, string> | null> {
    await this.ensureCacheFresh();

    const langCache = this.translationCache.get(languageCode);
    if (!langCache) return null;

    return langCache[namespace] || null;
  }

  async getAllNamespaces(languageCode: string): Promise<TranslationCache | null> {
    await this.ensureCacheFresh();
    return this.translationCache.get(languageCode) || null;
  }

  async getLanguage(languageCode: string): Promise<LanguageEntity | null> {
    await this.ensureCacheFresh();
    return this.languageCache[languageCode] || null;
  }

  async getActiveLanguages(): Promise<LanguageEntity[]> {
    await this.ensureCacheFresh();
    return Object.values(this.languageCache).filter(l => l.is_active);
  }

  async invalidateCache(): Promise<void> {
    this.cacheVersion++;
    this.lastRefresh = 0;
    this.logger.log(`i18n cache invalidated, version: ${this.cacheVersion}`);
  }

  async refreshCache(): Promise<void> {
    this.lastRefresh = 0;
    await this.ensureCacheFresh();
  }

  private async ensureCacheFresh(): Promise<void> {
    const now = Date.now();
    if (now - this.lastRefresh < this.CACHE_TTL && this.translationCache.size > 0) {
      return;
    }

    await this.loadTranslations();
    await this.loadLanguages();
    this.lastRefresh = now;
  }

  private async loadTranslations(): Promise<void> {
    const translations = await this.translationRepo
      .createQueryBuilder('t')
      .innerJoinAndSelect('t.language', 'l')
      .where('l.is_active = :active', { active: true })
      .andWhere('t.status = :status', { status: 'approved' })
      .select([
        't.id',
        't.language_id',
        't.namespace',
        't.key',
        't.value',
        't.is_plural',
        't.plural_forms',
        'l.code',
      ])
      .getMany();

    this.translationCache.clear();

    for (const t of translations) {
      const langCode = t.language?.code || t.language_id;
      if (!this.translationCache.has(langCode)) {
        this.translationCache.set(langCode, {});
      }
      const langCache = this.translationCache.get(langCode)!;
      if (!langCache[t.namespace]) {
        langCache[t.namespace] = {};
      }

      if (t.is_plural && t.plural_forms) {
        // Store plural forms with special key
        langCache[t.namespace][`${t.key}::plural`] = JSON.stringify(t.plural_forms);
      } else {
        langCache[t.namespace][t.key] = t.value;
      }
    }

    this.logger.debug(`Loaded translations for ${this.translationCache.size} languages`);
  }

  private async loadLanguages(): Promise<void> {
    const languages = await this.languageRepo.find({
      where: { is_active: true },
      order: { display_order: 'ASC' },
    });

    this.languageCache = {};
    for (const lang of languages) {
      this.languageCache[lang.code] = lang;
    }

    this.logger.debug(`Loaded ${languages.length} active languages`);
  }

  // Pluralization helper
  getPluralForm(translations: Record<string, string>, key: string, count: number): string {
    const pluralKey = `${key}::plural`;
    const pluralForms = translations[pluralKey];

    if (pluralForms) {
      try {
        const forms = JSON.parse(pluralForms);
        // Simplified plural rules - in production use a proper pluralization library
        if (count === 1 && forms.one) return forms.one;
        if (count === 0 && forms.zero) return forms.zero;
        if (forms.other) return forms.other;
      } catch {
        // Fall through to singular
      }
    }

    return translations[key] || key;
  }
}