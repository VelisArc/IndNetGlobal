import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationEntity } from '../entities/translation.entity';
import { LanguageEntity } from '../entities/language.entity';
import { I18nCacheService } from './i18n-cache.service';

export interface TranslationExportFormat {
  language_code: string;
  language_name: string;
  namespace: string;
  translations: Record<string, {
    value: string;
    context?: string;
    is_plural?: boolean;
    plural_forms?: Record<string, string>;
  }>;
}

export interface TranslationImportResult {
  created: number;
  updated: number;
  errors: Array<{ key: string; error: string }>;
}

@Injectable()
export class I18nImportExportService {
  private readonly logger = new Logger(I18nImportExportService.name);

  constructor(
    @InjectRepository(TranslationEntity)
    private readonly translationRepo: Repository<TranslationEntity>,
    @InjectRepository(LanguageEntity)
    private readonly languageRepo: Repository<LanguageEntity>,
    private readonly cacheService: I18nCacheService,
  ) {}

  async exportLanguage(languageCode: string): Promise<TranslationExportFormat[]> {
    const language = await this.languageRepo.findOne({
      where: { code: languageCode },
    });

    if (!language) {
      throw new Error(`Language ${languageCode} not found`);
    }

    const translations = await this.translationRepo.find({
      where: { language_id: language.id },
      order: { namespace: 'ASC', key: 'ASC' },
    });

    const byNamespace: Record<string, TranslationExportFormat['translations']> = {};

    for (const t of translations) {
      if (!byNamespace[t.namespace]) {
        byNamespace[t.namespace] = {};
      }
      byNamespace[t.namespace][t.key] = {
        value: t.value,
        context: t.context,
        is_plural: t.is_plural,
        plural_forms: t.plural_forms,
      };
    }

    return Object.entries(byNamespace).map(([namespace, translations]) => ({
      language_code: language.code,
      language_name: language.name,
      namespace,
      translations,
    }));
  }

  async exportAllLanguages(): Promise<TranslationExportFormat[]> {
    const languages = await this.languageRepo.find({
      where: { is_active: true },
    });

    const results: TranslationExportFormat[] = [];

    for (const lang of languages) {
      const exports = await this.exportLanguage(lang.code);
      results.push(...exports);
    }

    return results;
  }

  async importTranslations(
    languageCode: string,
    namespace: string,
    translations: Record<string, { value: string; context?: string; is_plural?: boolean; plural_forms?: Record<string, string> }>,
    options: { source?: 'machine' | 'human' | 'imported'; overwrite?: boolean } = {}
  ): Promise<TranslationImportResult> {
    const language = await this.languageRepo.findOne({
      where: { code: languageCode },
    });

    if (!language) {
      throw new Error(`Language ${languageCode} not found`);
    }

    const result: TranslationImportResult = {
      created: 0,
      updated: 0,
      errors: [],
    };

    const existingTranslations = await this.translationRepo.find({
      where: { language_id: language.id, namespace },
    });

    const existingMap = new Map(existingTranslations.map(t => [t.key, t]));

    for (const [key, data] of Object.entries(translations)) {
      try {
        const existing = existingMap.get(key);

        if (existing) {
          if (options.overwrite !== false) {
            existing.value = data.value;
            existing.context = data.context;
            existing.is_plural = data.is_plural || false;
            existing.plural_forms = data.plural_forms;
            existing.source = options.source || 'imported';
            existing.status = 'draft';
            await this.translationRepo.save(existing);
            result.updated++;
          }
        } else {
          const translation = this.translationRepo.create({
            language_id: language.id,
            namespace,
            key,
            value: data.value,
            context: data.context,
            is_plural: data.is_plural || false,
            plural_forms: data.plural_forms,
            source: options.source || 'imported',
            status: 'draft',
          });
          await this.translationRepo.save(translation);
          result.created++;
        }
      } catch (error) {
        result.errors.push({ key, error: error.message });
        this.logger.error(`Failed to import translation ${key}: ${error.message}`);
      }
    }

    await this.cacheService.invalidateCache();

    this.logger.log(`Imported translations for ${languageCode}/${namespace}: ${result.created} created, ${result.updated} updated, ${result.errors.length} errors`);
    return result;
  }

  async exportToJSON(languageCode: string): Promise<string> {
    const exports = await this.exportLanguage(languageCode);
    return JSON.stringify(exports, null, 2);
  }

  async exportToCSV(languageCode: string): Promise<string> {
    const exports = await this.exportLanguage(languageCode);
    const rows: string[] = ['namespace,key,value,context,is_plural,plural_forms'];

    for (const exp of exports) {
      for (const [key, data] of Object.entries(exp.translations)) {
        const pluralForms = data.plural_forms ? JSON.stringify(data.plural_forms).replace(/"/g, '""') : '';
        const context = data.context ? data.context.replace(/"/g, '""') : '';
        rows.push(`"${exp.namespace}","${key}","${data.value.replace(/"/g, '""')}","${context}",${data.is_plural},"${pluralForms}"`);
      }
    }

    return rows.join('\n');
  }

  async importFromCSV(languageCode: string, namespace: string, csvContent: string): Promise<TranslationImportResult> {
    const lines = csvContent.trim().split('\n');
    if (lines.length < 2) {
      throw new Error('CSV must have at least header and one data row');
    }

    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    const translations: Record<string, { value: string; context?: string; is_plural?: boolean; plural_forms?: Record<string, string> }> = {};

    for (let i = 1; i < lines.length; i++) {
      const values = this.parseCSVLine(lines[i]);
      if (values.length < 3) continue;

      const [csvNamespace, key, value, context, isPlural, pluralForms] = values;

      if (csvNamespace !== namespace) continue;

      translations[key] = {
        value,
        context: context || undefined,
        is_plural: isPlural === 'true',
        plural_forms: pluralForms ? JSON.parse(pluralForms) : undefined,
      };
    }

    return this.importTranslations(languageCode, namespace, translations);
  }

  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current);
    return result;
  }
}