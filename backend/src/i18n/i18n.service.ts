import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { LanguageEntity } from './entities/language.entity';
import { TranslationEntity } from './entities/translation.entity';
import { LocalePreferenceEntity } from './entities/locale-preference.entity';

type TranslationImport = {
  value: string;
  context?: string;
  is_plural?: boolean;
  plural_forms?: Record<string, string>;
};

@Injectable()
export class I18nService {
  private readonly logger = new Logger(I18nService.name);
  private readonly translationCache = new Map<string, string>();

  constructor(
    @InjectRepository(LanguageEntity)
    private readonly languageRepository: Repository<LanguageEntity>,
    @InjectRepository(TranslationEntity)
    private readonly translationRepository: Repository<TranslationEntity>,
    @InjectRepository(LocalePreferenceEntity)
    private readonly preferenceRepository: Repository<LocalePreferenceEntity>,
  ) {}

  async translate(key: string, namespace: string, languageCode: string, options?: Record<string, any> & { count?: number }): Promise<string> {
    const language = await this.languageRepository.findOne({ where: { code: languageCode, is_active: true } });
    const activeLanguage = language || await this.languageRepository.findOne({ where: { code: 'en', is_active: true } });
    if (!activeLanguage) return key;

    const cacheKey = `${activeLanguage.id}:${namespace}:${key}`;
    let translation = this.translationCache.get(cacheKey);
    if (translation === undefined) {
      const record = await this.translationRepository.findOne({
        where: { language_id: activeLanguage.id, namespace, key, status: 'approved' },
      });
      translation = record?.value;
      if (translation !== undefined) this.translationCache.set(cacheKey, translation);
    }
    if (translation === undefined && activeLanguage.code !== 'en') {
      const fallback = await this.languageRepository.findOne({ where: { code: 'en', is_active: true } });
      if (fallback) {
        const record = await this.translationRepository.findOne({ where: { language_id: fallback.id, namespace, key, status: 'approved' } });
        translation = record?.value;
      }
    }
    if (translation === undefined) return key;

    let output = translation;
    if (options?.count !== undefined) {
      const forms = await this.translationRepository.findOne({ where: { language_id: activeLanguage.id, namespace, key, status: 'approved' } });
      if (forms?.is_plural && forms.plural_forms) {
        const category = new Intl.PluralRules(activeLanguage.code).select(options.count);
        output = forms.plural_forms[category] || forms.plural_forms.other || output;
      }
    }
    for (const [name, value] of Object.entries(options || {})) {
      if (value !== undefined && value !== null) output = output.split(`{${name}}`).join(String(value));
    }
    return output;
  }

  async translateRich(keys: string[], namespace: string, languageCode: string, options?: Record<string, any> & { count?: number }): Promise<Record<string, string>> {
    const pairs = await Promise.all(keys.map(async key => [key, await this.translate(key, namespace, languageCode, options)] as const));
    return Object.fromEntries(pairs);
  }

  async getNamespaceTranslations(namespace: string, languageCode: string): Promise<Record<string, string>> {
    const language = await this.requireLanguage(languageCode);
    const records = await this.translationRepository.find({ where: { language_id: language.id, namespace, status: 'approved' } });
    return Object.fromEntries(records.map(record => [record.key, record.value]));
  }

  async getAllTranslations(languageCode: string): Promise<Record<string, Record<string, string>>> {
    const language = await this.requireLanguage(languageCode);
    const records = await this.translationRepository.find({ where: { language_id: language.id, status: 'approved' } });
    const grouped: Record<string, Record<string, string>> = {};
    for (const record of records) {
      (grouped[record.namespace] ||= {})[record.key] = record.value;
    }
    return grouped;
  }

  async getLanguages(activeOnly = true): Promise<LanguageEntity[]> {
    return this.languageRepository.find({
      where: activeOnly ? { is_active: true } : {},
      order: { display_order: 'ASC', name: 'ASC' },
    });
  }

  async getLanguage(code: string): Promise<LanguageEntity | null> {
    return this.languageRepository.findOne({ where: { code } });
  }

  async createLanguage(data: Partial<LanguageEntity>): Promise<LanguageEntity> {
    const language = this.languageRepository.create({ is_active: true, ...data });
    const saved = await this.languageRepository.save(language);
    this.invalidateCache();
    return saved;
  }

  async updateLanguage(code: string, data: Partial<LanguageEntity>): Promise<LanguageEntity> {
    const language = await this.requireLanguage(code);
    Object.assign(language, data, { id: language.id, code });
    const saved = await this.languageRepository.save(language);
    this.invalidateCache();
    return saved;
  }

  async deleteLanguage(code: string): Promise<void> {
    const language = await this.requireLanguage(code);
    await this.preferenceRepository.delete({ language_id: language.id });
    await this.translationRepository.delete({ language_id: language.id });
    await this.languageRepository.remove(language);
    this.invalidateCache();
  }

  async getLocalePreference(organizationId: string, userId?: string): Promise<LocalePreferenceEntity | null> {
    if (userId) {
      const userPreference = await this.preferenceRepository.findOne({
        where: { organization_id: organizationId, user_id: userId, is_active: true },
        relations: { language: true },
      });
      if (userPreference) return userPreference;
    }
    return this.preferenceRepository.findOne({
      where: { organization_id: organizationId, user_id: IsNull(), is_active: true },
      relations: { language: true },
    });
  }

  async setLocalePreference(
    organizationId: string,
    languageCode: string,
    userId?: string,
    formattingPreferences?: LocalePreferenceEntity['formatting_preferences'],
  ): Promise<LocalePreferenceEntity> {
    const language = await this.requireLanguage(languageCode);
    const userKey = userId || null;
    let preference = await this.preferenceRepository.findOne({
      where: { organization_id: organizationId, user_id: userId || IsNull() },
    });
    if (!preference) {
      preference = this.preferenceRepository.create({ organization_id: organizationId, user_id: userKey, language_id: language.id });
    }
    preference.language_id = language.id;
    preference.formatting_preferences = formattingPreferences || preference.formatting_preferences;
    preference.is_active = true;
    return this.preferenceRepository.save(preference);
  }

  async getEffectiveLanguage(organizationId: string, userId?: string): Promise<LanguageEntity | null> {
    const preference = await this.getLocalePreference(organizationId, userId);
    if (preference?.language) return preference.language;
    return this.languageRepository.findOne({ where: { code: 'en', is_active: true } });
  }

  async exportLanguage(languageCode: string): Promise<Record<string, TranslationImport> & Record<string, any>> {
    const language = await this.requireLanguage(languageCode);
    const records = await this.translationRepository.find({ where: { language_id: language.id } });
    const result: Record<string, any> = {};
    for (const record of records) {
      (result[record.namespace] ||= {})[record.key] = {
        value: record.value,
        context: record.context || undefined,
        is_plural: record.is_plural,
        plural_forms: record.plural_forms || undefined,
      };
    }
    return result;
  }

  async exportAllLanguages(): Promise<Record<string, any>> {
    const languages = await this.getLanguages(false);
    const result: Record<string, any> = {};
    for (const language of languages) result[language.code] = await this.exportLanguage(language.code);
    return result;
  }

  async importTranslations(
    languageCode: string,
    namespace: string,
    translations: Record<string, TranslationImport>,
    options: { source?: 'machine' | 'human' | 'imported'; overwrite?: boolean } = {},
  ): Promise<{ imported: number; skipped: number }> {
    const language = await this.requireLanguage(languageCode);
    let imported = 0;
    let skipped = 0;
    for (const [key, item] of Object.entries(translations)) {
      const existing = await this.translationRepository.findOne({ where: { language_id: language.id, namespace, key } });
      if (existing && !options.overwrite) {
        skipped++;
        continue;
      }
      const record = existing || this.translationRepository.create({ language_id: language.id, namespace, key });
      record.value = item.value;
      record.context = item.context || null;
      record.is_plural = item.is_plural ?? false;
      record.plural_forms = item.plural_forms || null;
      record.source = options.source || 'imported';
      record.status = 'approved';
      await this.translationRepository.save(record);
      imported++;
    }
    this.invalidateCache();
    return { imported, skipped };
  }

  async exportToJSON(languageCode: string): Promise<string> {
    return JSON.stringify(await this.exportLanguage(languageCode), null, 2);
  }

  async exportToCSV(languageCode: string): Promise<string> {
    const exported = await this.exportLanguage(languageCode);
    const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = ['namespace,key,value,context'];
    for (const [namespace, entries] of Object.entries(exported)) {
      for (const [key, data] of Object.entries(entries as Record<string, TranslationImport>)) {
        rows.push([namespace, key, data.value, data.context].map(quote).join(','));
      }
    }
    return rows.join('\n');
  }

  async importFromCSV(languageCode: string, namespace: string, csvContent: string): Promise<{ imported: number; skipped: number }> {
    const lines = csvContent.split(/\r?\n/).filter(Boolean);
    const rows = lines[0]?.toLowerCase().startsWith('namespace,') ? lines.slice(1) : lines;
    const translations: Record<string, TranslationImport> = {};
    for (const line of rows) {
      const [rowNamespace, key, value, context] = this.parseCsvRow(line);
      if (!key) continue;
      translations[key] = { value, context };
      if (rowNamespace && rowNamespace !== namespace) this.logger.warn(`Import row namespace ${rowNamespace} ignored; using ${namespace}`);
    }
    return this.importTranslations(languageCode, namespace, translations, { source: 'imported', overwrite: true });
  }

  invalidateCache(): void {
    this.translationCache.clear();
  }

  async refreshCache(): Promise<void> {
    this.invalidateCache();
  }

  async formatDate(date: Date, organizationId: string, userId?: string): Promise<string> {
    const language = await this.getEffectiveLanguage(organizationId, userId);
    return new Intl.DateTimeFormat(language?.code || 'en', { dateStyle: 'medium' }).format(date);
  }

  async formatNumber(value: number, organizationId: string, userId?: string, options?: { decimalPlaces?: number }): Promise<string> {
    const [language, preference] = await Promise.all([
      this.getEffectiveLanguage(organizationId, userId),
      this.getLocalePreference(organizationId, userId),
    ]);
    const decimalPlaces = options?.decimalPlaces ?? preference?.formatting_preferences?.number_format?.decimal_places;
    return new Intl.NumberFormat(language?.code || 'en', decimalPlaces === undefined ? {} : {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    }).format(value);
  }

  async formatCurrency(value: number, organizationId: string, userId?: string): Promise<string> {
    const [language, preference] = await Promise.all([
      this.getEffectiveLanguage(organizationId, userId),
      this.getLocalePreference(organizationId, userId),
    ]);
    const currency = preference?.formatting_preferences?.currency?.code || language?.metadata?.currency_code || 'USD';
    const fractionDigits = preference?.formatting_preferences?.currency?.decimal_places;
    return new Intl.NumberFormat(language?.code || 'en', {
      style: 'currency',
      currency,
      ...(fractionDigits === undefined ? {} : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }),
    }).format(value);
  }

  private async requireLanguage(code: string): Promise<LanguageEntity> {
    const language = await this.languageRepository.findOne({ where: { code } });
    if (!language) throw new NotFoundException(`Language ${code} was not found`);
    return language;
  }

  private parseCsvRow(line: string): string[] {
    const values: string[] = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index++) {
      const char = line[index];
      if (char === '"' && quoted && line[index + 1] === '"') {
        value += '"';
        index++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === ',' && !quoted) {
        values.push(value);
        value = '';
      } else {
        value += char;
      }
    }
    values.push(value);
    return values;
  }
}
