import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import * as __decoratedTypes0 from 'cache-manager';
import { Locale, TextDirection } from './entities/locale.entity';
import { Translation, TranslationStatus, TranslationSource } from './entities/translation.entity';
import { TranslationKey } from './entities/translation-key.entity';
import { Currency, CurrencyType } from './entities/currency.entity';
import { CurrencyRate, RateSource, RateType } from './entities/currency-rate.entity';
import { NumberFormat } from './entities/number-format.entity';
import { DateTimeFormat } from './entities/date-time-format.entity';
import { LocalizationSettings, TranslationMode, FallbackStrategy } from './entities/localization-settings.entity';
import { TranslationService } from './translation.service';
import { LocaleService } from './locale.service';
import { CurrencyService } from './currency.service';
import { DateTimeService } from './date-time.service';
import { NumberFormatService } from './number-format.service';

export interface LocalizationContext {
  organizationId: string;
  localeCode: string;
  userId?: string;
  namespace?: string;
  fallbackLocales?: string[];
}

export interface FormattedValue {
  value: string;
  localeCode: string;
  formatted: string;
  currencyCode?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class LocalizationService implements OnModuleInit {
  private readonly logger = new Logger(LocalizationService.name);
  private supportedLocales: Map<string, Locale> = new Map();
  private defaultLocale: string = 'en';

  constructor(
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
    @InjectRepository(Translation)
    private readonly translationRepository: Repository<Translation>,
    @InjectRepository(TranslationKey)
    private readonly translationKeyRepository: Repository<TranslationKey>,
    @InjectRepository(Currency)
    private readonly currencyRepository: Repository<Currency>,
    @InjectRepository(CurrencyRate)
    private readonly currencyRateRepository: Repository<CurrencyRate>,
    @InjectRepository(NumberFormat)
    private readonly numberFormatRepository: Repository<NumberFormat>,
    @InjectRepository(DateTimeFormat)
    private readonly dateTimeFormatRepository: Repository<DateTimeFormat>,
    @InjectRepository(LocalizationSettings)
    private readonly settingsRepository: Repository<LocalizationSettings>,
    private readonly translationService: TranslationService,
    private readonly localeService: LocaleService,
    private readonly currencyService: CurrencyService,
    private readonly dateTimeService: DateTimeService,
    private readonly numberFormatService: NumberFormatService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(CACHE_MANAGER) private readonly cacheManager: __decoratedTypes0.Cache,
  ) {}

  async onModuleInit() {
    await this.loadSupportedLocales();
    this.logger.log('Localization Service initialized');
  }

  private async loadSupportedLocales() {
    const locales = await this.localeRepository.find({
      where: { status: 'active' as any },
      order: { is_default: 'DESC', name: 'ASC' },
    });

    for (const locale of locales) {
      this.supportedLocales.set(locale.code, locale);
      if (locale.is_default) {
        this.defaultLocale = locale.code;
      }
    }

    // Ensure default locale exists
    if (!this.supportedLocales.has(this.defaultLocale)) {
      this.defaultLocale = 'en';
    }

    this.logger.log(`Loaded ${this.supportedLocales.size} supported locales`);
  }

  // ============ Locale Management ============

  getSupportedLocales(): Locale[] {
    return Array.from(this.supportedLocales.values());
  }

  getLocale(code: string): Locale | undefined {
    return this.supportedLocales.get(code);
  }

  getDefaultLocale(): string {
    return this.defaultLocale;
  }

  async createLocale(locale: Partial<Locale>): Promise<Locale> {
    const newLocale = this.localeRepository.create(locale as Locale);
    const saved = await this.localeRepository.save(newLocale);
    this.supportedLocales.set(saved.code, saved);
    return saved;
  }

  async updateLocale(code: string, updates: Partial<Locale>): Promise<Locale> {
    await this.localeRepository.update(code, updates);
    const locale = await this.localeRepository.findOne({ where: { code } });
    if (locale) this.supportedLocales.set(code, locale);
    return locale!;
  }

  async deleteLocale(code: string): Promise<void> {
    await this.localeRepository.delete(code);
    this.supportedLocales.delete(code);
  }

  // ============ Translation ============

  async translate(
    context: LocalizationContext,
    key: string,
    params?: Record<string, any>,
    options?: {
      namespace?: string;
      defaultValue?: string;
      useFallback?: boolean;
    }
  ): Promise<string> {
    const cacheKey = `trans:${context.organizationId}:${context.localeCode}:${options?.namespace || 'default'}:${key}`;

    // Try cache first
    const cached = await this.cacheManager.get<string>(cacheKey);
    if (cached) return this.interpolate(cached, params);

    const translation = await this.findTranslation(
      context.organizationId,
      context.localeCode,
      key,
      options?.namespace,
      context.fallbackLocales,
    );

    if (translation) {
      await this.cacheManager.set(cacheKey, translation.value, 3600000); // 1 hour
      return this.interpolate(translation.value, params);
    }

    if (options?.defaultValue) {
      return this.interpolate(options.defaultValue, params);
    }

    return key; // Return key as fallback
  }

  async translateRich(
    context: LocalizationContext,
    key: string,
    params?: Record<string, any>,
    options?: {
      namespace?: string;
      defaultValue?: string;
      useFallback?: boolean;
    }
  ): Promise<{ value: string; localeCode: string; pluralForm?: string }> {
    const translation = await this.findTranslation(
      context.organizationId,
      context.localeCode,
      key,
      options?.namespace,
      context.fallbackLocales,
    );

    if (translation) {
      return {
        value: this.interpolate(translation.value, params),
        localeCode: translation.locale?.code || context.localeCode,
      };
    }

    return { value: options?.defaultValue || key, localeCode: context.localeCode };
  }

  private async findTranslation(
    organizationId: string,
    localeCode: string,
    key: string,
    namespace: string = 'default',
    fallbackLocales?: string[],
  ): Promise<Translation | null> {
    // Try exact match
    const findInLocale = (code: string) => this.translationRepository.createQueryBuilder('translation')
      .leftJoinAndSelect('translation.locale', 'locale')
      .leftJoinAndSelect('translation.translation_key', 'translationKey')
      .where('translation.organization_id = :organizationId', { organizationId })
      .andWhere('locale.code = :localeCode', { localeCode: code })
      .andWhere('translationKey.namespace = :namespace', { namespace })
      .andWhere('translationKey.key = :key', { key })
      .andWhere('translation.status = :status', { status: TranslationStatus.APPROVED })
      .getOne();

    let translation = await findInLocale(localeCode);

    if (translation) return translation;

    // Try fallback locales
    const localesToTry = fallbackLocales || await this.getFallbackChain(organizationId, localeCode);

    for (const fallbackLocale of localesToTry) {
      if (fallbackLocale === localeCode) continue;

      translation = await findInLocale(fallbackLocale);

      if (translation) {
        // Cache fallback translation
        return translation;
      }
    }

    return null;
  }

  private async getFallbackChain(organizationId: string, localeCode: string): Promise<string[]> {
    const settings = await this.getLocalizationSettings(organizationId, localeCode);
    if (settings?.fallbackLocales?.length) {
      return settings.fallbackLocales;
    }

    const locale = this.supportedLocales.get(localeCode);
    const chain: string[] = [];

    const parentCode = locale?.metadata?.parent_code;
    if (typeof parentCode === 'string') {
      chain.push(parentCode);
    } else if (locale?.parent_locale_ids?.length) {
      const parents = await this.localeRepository.findBy({ id: In(locale.parent_locale_ids) });
      chain.push(...parents.map(parent => parent.code));
    }

    chain.push(this.defaultLocale);
    return chain.filter(c => c !== localeCode);
  }

  async getLocalizationSettings(
    organizationId: string,
    localeCode: string,
  ): Promise<LocalizationSettings | null> {
    return this.settingsRepository.findOne({
      where: { organizationId, localeCode, isEnabled: true },
    });
  }

  private interpolate(template: string, params?: Record<string, any>): string {
    if (!params) return template;

    return template.replace(/\{(\w+)\}/g, (match, key) => {
      return params[key] !== undefined ? String(params[key]) : match;
    });
  }

  // ============ Pluralization ============

  async getPluralForm(
    context: LocalizationContext,
    key: string,
    count: number,
    params?: Record<string, any>,
  ): Promise<string> {
    const translation = await this.findTranslation(
      context.organizationId,
      context.localeCode,
      key,
      'plural',
    );

    const pluralForms = translation?.translation_key?.plural_forms;
    if (!pluralForms) {
      return this.translate(context, key, { ...params, count });
    }

    const locale = this.supportedLocales.get(context.localeCode);
    if (typeof locale?.plural_rules?.rule !== 'function') {
      return this.translate(context, key, { ...params, count });
    }

    const category = locale.plural_rules.rule(count);
    const categories = locale.plural_rules.categories;
    const formKey = categories[category] || 'other';

    const form = pluralForms[formKey] || pluralForms.other;
    if (form) {
      return this.interpolate(form, { ...params, count });
    }

    return this.translate(context, key, { ...params, count });
  }

  // ============ Number Formatting ============

  async formatNumber(
    context: LocalizationContext,
    value: number,
    options?: {
      type?: 'decimal' | 'percent' | 'currency' | 'compact' | 'scientific';
      currencyCode?: string;
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      notation?: 'standard' | 'scientific' | 'engineering' | 'compact';
      compactDisplay?: 'short' | 'long';
    }
  ): Promise<FormattedValue> {
    const locale = this.supportedLocales.get(context.localeCode);
    const numberFormat = await this.numberFormatService.getNumberFormat(
      context.localeCode,
      options?.type || 'decimal',
    );

    const formatted = this.numberFormatService.format(value, numberFormat, options);

    return {
      value: String(value),
      localeCode: context.localeCode,
      formatted,
      currencyCode: options?.currencyCode,
      metadata: {
        type: options?.type || 'decimal',
        notation: options?.notation,
      },
    };
  }

  // ============ Currency Formatting ============

  async formatCurrency(
    context: LocalizationContext,
    value: number,
    currencyCode: string,
    options?: {
      minimumFractionDigits?: number;
      maximumFractionDigits?: number;
      useGrouping?: boolean;
      symbolDisplay?: 'symbol' | 'code' | 'name' | 'narrow';
    }
  ): Promise<FormattedValue> {
    const currency = await this.currencyService.getCurrency(currencyCode);
    const locale = this.supportedLocales.get(context.localeCode);

    const formatted = this.currencyService.format(value, currency, locale, options);

    return {
      value: String(value),
      localeCode: context.localeCode,
      formatted,
      currencyCode,
      metadata: {
        currency: currency?.name,
        symbol: currency?.symbol,
      },
    };
  }

  async convertCurrency(
    fromCurrency: string,
    toCurrency: string,
    amount: number,
    date?: Date,
  ): Promise<{ convertedAmount: number; rate: number; date: Date }> {
    const rate = await this.currencyService.getExchangeRate(fromCurrency, toCurrency, date);
    return {
      convertedAmount: rate.mul(amount).toNumber(),
      rate: rate.toNumber(),
      date: date || new Date(),
    };
  }

  // ============ Date/Time Formatting ============

  async formatDate(
    context: LocalizationContext,
    date: Date | string | number,
    options?: {
      type?: 'short' | 'medium' | 'long' | 'full' | 'relative';
      timeZone?: string;
      calendar?: string;
    }
  ): Promise<FormattedValue> {
    const locale = this.supportedLocales.get(context.localeCode);
    const dateTimeFormat = await this.dateTimeService.getDateTimeFormat(context.localeCode);

    const formatted = this.dateTimeService.format(date, dateTimeFormat, options);

    return {
      value: date instanceof Date ? date.toISOString() : String(date),
      localeCode: context.localeCode,
      formatted,
      metadata: {
        type: options?.type || 'medium',
        timeZone: options?.timeZone,
      },
    };
  }

  async formatDateTime(
    context: LocalizationContext,
    date: Date | string | number,
    options?: {
      dateType?: 'short' | 'medium' | 'long' | 'full';
      timeType?: 'short' | 'medium' | 'long' | 'full';
      timeZone?: string;
    }
  ): Promise<FormattedValue> {
    const dateTimeFormat = await this.dateTimeService.getDateTimeFormat(context.localeCode);

    const formatted = this.dateTimeService.formatDateTime(date, dateTimeFormat, options);

    return {
      value: date instanceof Date ? date.toISOString() : String(date),
      localeCode: context.localeCode,
      formatted,
      metadata: {
        dateType: options?.dateType || 'medium',
        timeType: options?.timeType || 'short',
      },
    };
  }

  async formatRelativeTime(
    context: LocalizationContext,
    date: Date | string | number,
    baseDate?: Date,
  ): Promise<string> {
    return this.dateTimeService.formatRelative(date, baseDate || new Date(), context.localeCode);
  }

  // ============ Timezone ============

  async convertTimezone(
    date: Date | string | number,
    fromTimezone: string,
    toTimezone: string,
  ): Promise<Date> {
    return this.dateTimeService.convertTimezone(date, fromTimezone, toTimezone);
  }

  getTimezones(): string[] {
    return Intl.supportedValuesOf('timeZone');
  }

  // ============ RTL Support ============

  isRTL(localeCode: string): boolean {
    const locale = this.supportedLocales.get(localeCode);
    return locale?.is_rtl ?? this.localeService.getTextDirection(localeCode) === TextDirection.RTL;
  }

  getTextDirection(localeCode: string): TextDirection {
    const locale = this.supportedLocales.get(localeCode);
    return locale?.is_rtl ? TextDirection.RTL : this.localeService.getTextDirection(localeCode);
  }

  // ============ Calendar ============

  getCalendarConfig(localeCode: string) {
    const locale = this.supportedLocales.get(localeCode);
    return (locale?.metadata?.calendar as { type?: string; firstDayOfWeek?: number; weekendDays?: number[] } | undefined) || {
      type: locale?.calendar_system || 'gregorian',
      firstDayOfWeek: 0,
      weekendDays: [0, 6],
    };
  }

  // ============ Numbering System ============

  getNumberingSystem(localeCode: string) {
    const locale = this.supportedLocales.get(localeCode);
    return (locale?.metadata?.numberingSystem as { type?: string; digits?: string[] } | undefined) || {
      type: 'latn',
      digits: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
    };
  }

  // ============ Validation ============

  async validateTranslation(
    organizationId: string,
    localeCode: string,
    key: string,
    value: string,
    namespace: string = 'default',
  ): Promise<{ valid: boolean; errors: string[]; warnings: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check placeholders
    const sourceTranslation = await this.translationRepository.createQueryBuilder('translation')
      .innerJoinAndSelect('translation.locale', 'locale')
      .innerJoinAndSelect('translation.translation_key', 'translationKey')
      .where('translation.organization_id = :organizationId', { organizationId })
      .andWhere('locale.code = :localeCode', { localeCode: this.defaultLocale })
      .andWhere('translationKey.namespace = :namespace', { namespace })
      .andWhere('translationKey.key = :key', { key })
      .getOne();

    if (sourceTranslation) {
      const sourcePlaceholders = this.extractPlaceholders(sourceTranslation.value);
      const targetPlaceholders = this.extractPlaceholders(value);

      for (const placeholder of sourcePlaceholders) {
        if (!targetPlaceholders.includes(placeholder)) {
          warnings.push(`Missing placeholder: ${placeholder}`);
        }
      }

      for (const placeholder of targetPlaceholders) {
        if (!sourcePlaceholders.includes(placeholder)) {
          warnings.push(`Extra placeholder: ${placeholder}`);
        }
      }
    }

    // Check length
    if (value.length > 5000) {
      warnings.push('Translation is very long (>5000 chars)');
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  private extractPlaceholders(text: string): string[] {
    const matches = text.match(/\{(\w+)\}/g);
    return matches ? matches.map(m => m.slice(1, -1)) : [];
  }

  // ============ Bulk Operations ============

  async importTranslations(
    organizationId: string,
    localeCode: string,
    translations: Array<{
      key: string;
      value: string;
      namespace?: string;
      context?: string;
      description?: string;
      placeholders?: any[];
      pluralForms?: any;
    }>,
    options?: {
      source?: TranslationSource;
      autoApprove?: boolean;
      overwrite?: boolean;
    }
  ): Promise<{ imported: number; updated: number; skipped: number; errors: string[] }> {
    let imported = 0, updated = 0, skipped = 0;
    const errors: string[] = [];

    for (const t of translations) {
      try {
        const [locale, translationKey] = await Promise.all([
          this.localeRepository.findOne({ where: { organization_id: organizationId, code: localeCode } }),
          this.translationKeyRepository.findOne({
            where: { organization_id: organizationId, namespace: t.namespace || 'default', key: t.key },
          }),
        ]);
        if (!locale || !translationKey) throw new Error(`Locale or translation key not found for ${t.key}`);

        if (t.context !== undefined) translationKey.context = t.context;
        if (t.description !== undefined) translationKey.description = t.description;
        if (t.placeholders !== undefined) translationKey.placeholders = t.placeholders;
        if (t.pluralForms !== undefined) translationKey.plural_forms = t.pluralForms;
        await this.translationKeyRepository.save(translationKey);

        const existing = await this.translationRepository.findOne({
          where: { organization_id: organizationId, locale_id: locale.id, translation_key_id: translationKey.id },
        });

        if (existing && !options?.overwrite) {
          skipped++;
          continue;
        }

        const status = options?.autoApprove ? TranslationStatus.APPROVED : TranslationStatus.PENDING_REVIEW;
        const source = options?.source || TranslationSource.IMPORTED;
        const translation = this.translationRepository.create({
          organization_id: organizationId,
          locale_id: locale.id,
          project_id: translationKey.project_id,
          translation_key_id: translationKey.id,
          value: t.value,
          context_data: t.context ? { context: t.context } : undefined,
          status,
        is_machine_translated: source === TranslationSource.MACHINE,
          metadata: { source },
        });

        if (existing) {
          existing.value = t.value;
          existing.context_data = t.context ? { ...existing.context_data, context: t.context } : existing.context_data;
          if (options?.autoApprove) existing.status = TranslationStatus.APPROVED;
          existing.is_machine_translated = source === TranslationSource.MACHINE;
          existing.metadata = { ...existing.metadata, source };
          await this.translationRepository.save(existing);
          updated++;
        } else {
          await this.translationRepository.save(translation);
          imported++;
        }
      } catch (error) {
        errors.push(`Failed to import ${t.key}: ${error.message}`);
      }
    }

    return { imported, updated, skipped, errors };
  }

  async exportTranslations(
    organizationId: string,
    localeCode: string,
    namespace?: string,
  ): Promise<Record<string, string>> {
    const translations = await this.translationRepository.createQueryBuilder('translation')
      .innerJoinAndSelect('translation.locale', 'locale')
      .innerJoinAndSelect('translation.translation_key', 'translationKey')
      .where('translation.organization_id = :organizationId', { organizationId })
      .andWhere('locale.code = :localeCode', { localeCode })
      .andWhere('translationKey.namespace = :namespace', { namespace: namespace || 'default' })
      .andWhere('translation.status = :status', { status: TranslationStatus.APPROVED })
      .getMany();

    const result: Record<string, string> = {};
    for (const t of translations) {
      if (t.translation_key) result[t.translation_key.key] = t.value;
    }

    return result;
  }
}
