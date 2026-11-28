import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Translation, TranslationStatus, TranslationSource, PluralForms, Placeholder } from './entities/translation.entity';
import { Locale } from './entities/locale.entity';
import { TranslationKey } from './entities/translation-key.entity';

export interface TranslationJob {
  id: string;
  organizationId: string;
  sourceLocale: string;
  targetLocales: string[];
  keys: string[];
  namespace: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assignedTo?: string;
  status: 'pending' | 'in_progress' | 'review' | 'completed' | 'failed';
  progress: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

export interface MachineTranslationRequest {
  sourceLocale: string;
  targetLocale: string;
  text: string;
  context?: string;
  domain?: string;
}

export interface MachineTranslationResponse {
  translatedText: string;
  confidence: number;
  alternatives: string[];
  provider: string;
  detectedLanguage?: string;
}

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);
  private translationJobs: Map<string, TranslationJob> = new Map();
  private providers: Map<string, MachineTranslationProvider> = new Map();

  constructor(
    @InjectRepository(Translation)
    private readonly translationRepository: Repository<Translation>,
    @InjectRepository(Locale)
    private readonly localeRepository: Repository<Locale>,
    @InjectRepository(TranslationKey)
    private readonly keyRepository: Repository<TranslationKey>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    // Register machine translation providers
    this.providers.set('google', {
      name: 'Google Translate',
      translate: async (req: MachineTranslationRequest): Promise<MachineTranslationResponse> => {
        // Integration with Google Translate API
        return {
          translatedText: `[GOOGLE] ${req.text}`,
          confidence: 0.9,
          alternatives: [],
          provider: 'google',
        };
      },
      supportedLanguages: ['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'as'],
      priority: 1,
      enabled: true,
    });

    this.providers.set('azure', {
      name: 'Azure Translator',
      translate: async (req: MachineTranslationRequest): Promise<MachineTranslationResponse> => {
        // Integration with Azure Translator API
        return {
          translatedText: `[AZURE] ${req.text}`,
          confidence: 0.88,
          alternatives: [],
          provider: 'azure',
        };
      },
      supportedLanguages: ['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'as'],
      priority: 2,
      enabled: true,
    });

    this.providers.set('deepl', {
      name: 'DeepL',
      translate: async (req: MachineTranslationRequest): Promise<MachineTranslationResponse> => {
        // Integration with DeepL API
        return {
          translatedText: `[DEEPL] ${req.text}`,
          confidence: 0.92,
          alternatives: [],
          provider: 'deepl',
        };
      },
      supportedLanguages: ['en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'as'],
      priority: 3,
      enabled: true,
    });
  }

  // ============ Translation Management ============

  async createTranslation(data: {
    organizationId: string;
    localeCode: string;
    namespace: string;
    key: string;
    value: string;
    context?: string;
    description?: string;
    placeholders?: Placeholder[];
    pluralForms?: PluralForms;
    source?: TranslationSource;
    translatedBy?: string;
  }): Promise<Translation> {
    const [locale, key] = await Promise.all([
      this.localeRepository.findOne({ where: { code: data.localeCode, organization_id: data.organizationId } }),
      this.keyRepository.findOne({ where: { key: data.key, namespace: data.namespace, organization_id: data.organizationId } }),
    ]);
    if (!locale) throw new Error(`Locale ${data.localeCode} not found`);
    if (!key) throw new Error(`Translation key ${data.key} not found`);

    if (data.context !== undefined || data.description !== undefined || data.placeholders !== undefined || data.pluralForms !== undefined) {
      if (data.context !== undefined) key.context = data.context;
      if (data.description !== undefined) key.description = data.description;
      if (data.placeholders !== undefined) key.placeholders = data.placeholders.map(placeholder => ({
        ...placeholder,
        type: placeholder.type || 'string',
        required: placeholder.required ?? true,
      }));
      if (data.pluralForms !== undefined) key.plural_forms = data.pluralForms;
      await this.keyRepository.save(key);
    }

    const translation = this.translationRepository.create({
      organization_id: data.organizationId,
      project_id: key.project_id,
      locale_id: locale.id,
      translation_key_id: key.id,
      value: data.value,
      context_data: data.context ? { context: data.context } : undefined,
      status: TranslationStatus.PENDING_REVIEW,
      is_machine_translated: data.source === TranslationSource.MACHINE,
      translated_by: data.translatedBy,
      metadata: { source: data.source || TranslationSource.MANUAL },
    });

    return this.translationRepository.save(translation);
  }

  async getTranslation(
    localeCode: string,
    namespace: string,
    key: string,
  ): Promise<Translation | null> {
    return this.translationRepository.createQueryBuilder('translation')
      .innerJoinAndSelect('translation.locale', 'locale')
      .innerJoinAndSelect('translation.translation_key', 'translationKey')
      .where('locale.code = :localeCode', { localeCode })
      .andWhere('translationKey.namespace = :namespace', { namespace })
      .andWhere('translationKey.key = :key', { key })
      .andWhere('translation.status = :status', { status: TranslationStatus.APPROVED })
      .getOne();
  }

  async updateTranslation(
    id: string,
    updates: {
      value?: string;
      context?: string;
      description?: string;
      placeholders?: Placeholder[];
      pluralForms?: PluralForms;
      status?: TranslationStatus;
      reviewedBy?: string;
      approvedBy?: string;
    },
  ): Promise<Translation> {
    const translation = await this.translationRepository.findOne({ where: { id } });
    if (!translation) throw new Error('Translation not found');

    if (updates.value !== undefined) translation.value = updates.value;
    if (updates.context !== undefined) translation.context_data = { ...translation.context_data, context: updates.context };
    if (updates.description !== undefined || updates.placeholders !== undefined || updates.pluralForms !== undefined) {
      const key = await this.keyRepository.findOne({ where: { id: translation.translation_key_id } });
      if (key) {
        if (updates.description !== undefined) key.description = updates.description;
        if (updates.placeholders !== undefined) key.placeholders = updates.placeholders.map(placeholder => ({
          ...placeholder,
          type: placeholder.type || 'string',
          required: placeholder.required ?? true,
        }));
        if (updates.pluralForms !== undefined) key.plural_forms = updates.pluralForms;
        await this.keyRepository.save(key);
      }
    }
    if (updates.status !== undefined) translation.status = updates.status;

    if (updates.status === TranslationStatus.APPROVED && !translation.reviewed_at) {
      translation.reviewed_at = new Date();
      translation.reviewed_by = updates.approvedBy;
    }

    if (updates.status === TranslationStatus.PENDING_REVIEW && !translation.reviewed_at) {
      translation.reviewed_at = new Date();
      translation.reviewed_by = updates.reviewedBy;
    }

    return this.translationRepository.save(translation);
  }

  async approveTranslation(id: string, approvedBy: string): Promise<Translation> {
    return this.updateTranslation(id, {
      status: TranslationStatus.APPROVED,
      approvedBy,
    });
  }

  async rejectTranslation(id: string, reason: string): Promise<Translation> {
    const translation = await this.translationRepository.findOne({ where: { id } });
    if (!translation) throw new Error('Translation not found');

    translation.status = TranslationStatus.REJECTED;
    translation.metadata = { ...translation.metadata, rejectionReason: reason };

    return this.translationRepository.save(translation);
  }

  async deleteTranslation(id: string): Promise<void> {
    await this.translationRepository.delete(id);
  }

  async getTranslations(filters: {
    organizationId?: string;
    localeCode?: string;
    namespace?: string;
    status?: TranslationStatus;
    source?: TranslationSource;
    translatedBy?: string;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<Translation[]> {
    const query = this.translationRepository.createQueryBuilder('t')
      .leftJoinAndSelect('t.locale', 'locale')
      .leftJoinAndSelect('t.translation_key', 'translationKey');

    if (filters.organizationId) query.andWhere('t.organization_id = :organizationId', { organizationId: filters.organizationId });
    if (filters.localeCode) query.andWhere('locale.code = :localeCode', { localeCode: filters.localeCode });
    if (filters.namespace) query.andWhere('translationKey.namespace = :namespace', { namespace: filters.namespace });
    if (filters.status) query.andWhere('t.status = :status', { status: filters.status });
    if (filters.source === TranslationSource.MACHINE) query.andWhere('t.is_machine_translated = true');
    else if (filters.source) query.andWhere('t.is_machine_translated = false');
    if (filters.translatedBy) query.andWhere('t.translated_by = :translatedBy', { translatedBy: filters.translatedBy });
    if (filters.fromDate) query.andWhere('t.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters.toDate) query.andWhere('t.created_at <= :toDate', { toDate: filters.toDate });

    query.orderBy('t.created_at', 'DESC');
    if (filters.limit) query.limit(filters.limit);
    if (filters.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // ============ Machine Translation ============

  async translateWithMachine(request: MachineTranslationRequest): Promise<MachineTranslationResponse> {
    // Try providers in priority order
    const sortedProviders = Array.from(this.providers.values())
      .filter(p => p.enabled && p.supportedLanguages.includes(request.targetLocale))
      .sort((a, b) => a.priority - b.priority);

    for (const provider of sortedProviders) {
      try {
        const result = await provider.translate(request);
        if (result.confidence > 0.5) {
          return result;
        }
      } catch (error) {
        this.logger.warn(`Provider ${provider.name} failed: ${error.message}`);
      }
    }

    // Fallback: return original text
    return {
      translatedText: request.text,
      confidence: 0,
      alternatives: [],
      provider: 'none',
    };
  }

  async batchTranslate(requests: MachineTranslationRequest[]): Promise<MachineTranslationResponse[]> {
    return Promise.all(requests.map(r => this.translateWithMachine(r)));
  }

  async translateWithGlossary(
    request: MachineTranslationRequest,
    glossary: Array<{ source: string; target: string }>,
  ): Promise<MachineTranslationResponse> {
    // Apply glossary before translation
    let text = request.text;
    for (const entry of glossary) {
      const regex = new RegExp(entry.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      text = text.replace(regex, entry.target);
    }

    const result = await this.translateWithMachine({ ...request, text });

    // Apply glossary after translation for any missed terms
    for (const entry of glossary) {
      const regex = new RegExp(entry.source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      result.translatedText = result.translatedText.replace(regex, entry.target);
    }

    return result;
  }

  // ============ Translation Jobs ============

  async createTranslationJob(job: Omit<TranslationJob, 'id' | 'createdAt' | 'updatedAt' | 'progress' | 'status'> & { status?: TranslationJob['status'] }): Promise<TranslationJob> {
    const newJob: TranslationJob = {
      ...job,
      status: job.status || 'pending',
      id: `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      progress: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.translationJobs.set(newJob.id, newJob);
    return newJob;
  }

  async getTranslationJob(jobId: string): Promise<TranslationJob | undefined> {
    return this.translationJobs.get(jobId);
  }

  async updateTranslationJob(jobId: string, updates: Partial<TranslationJob>): Promise<TranslationJob> {
    const job = this.translationJobs.get(jobId);
    if (!job) throw new Error('Translation job not found');

    Object.assign(job, updates, { updatedAt: new Date() });
    if (updates.status === 'completed') {
      job.completedAt = new Date();
      job.progress = 100;
    }

    this.translationJobs.set(jobId, job);
    return job;
  }

  async processTranslationJob(jobId: string): Promise<void> {
    const job = this.translationJobs.get(jobId);
    if (!job) throw new Error('Translation job not found');

    job.status = 'in_progress';
    job.updatedAt = new Date();
    this.translationJobs.set(jobId, job);

    const totalKeys = job.keys.length;
    let processed = 0;

    for (const targetLocale of job.targetLocales) {
      for (const key of job.keys) {
        try {
          // Get source translation
          const sourceTranslation = await this.translationRepository.createQueryBuilder('translation')
            .innerJoinAndSelect('translation.locale', 'locale')
            .innerJoinAndSelect('translation.translation_key', 'translationKey')
            .where('translation.organization_id = :organizationId', { organizationId: job.organizationId })
            .andWhere('locale.code = :localeCode', { localeCode: job.sourceLocale })
            .andWhere('translationKey.namespace = :namespace', { namespace: job.namespace })
            .andWhere('translationKey.key = :key', { key })
            .andWhere('translation.status = :status', { status: TranslationStatus.APPROVED })
            .getOne();

          if (!sourceTranslation) continue;

          // Check if translation already exists
          const target = await this.localeRepository.findOne({ where: { organization_id: job.organizationId, code: targetLocale } });
          const targetKey = await this.keyRepository.findOne({ where: { organization_id: job.organizationId, namespace: job.namespace, key } });
          const existing = target && targetKey
            ? await this.translationRepository.findOne({ where: { organization_id: job.organizationId, locale_id: target.id, translation_key_id: targetKey.id } })
            : null;

          if (existing) continue;

          // Machine translate
          const result = await this.translateWithMachine({
            sourceLocale: job.sourceLocale,
            targetLocale: targetLocale,
            text: sourceTranslation.value,
            context: sourceTranslation.context_data?.context || sourceTranslation.translation_key?.context,
          });

          if (result.confidence > 0.7) {
            await this.createTranslation({
              organizationId: job.organizationId,
              localeCode: targetLocale,
              namespace: job.namespace,
              key,
              value: result.translatedText,
              context: sourceTranslation.context_data?.context || sourceTranslation.translation_key?.context,
              placeholders: sourceTranslation.translation_key?.placeholders,
              pluralForms: sourceTranslation.translation_key?.plural_forms,
              source: TranslationSource.MACHINE,
            });
          }

          processed++;
          job.progress = Math.round((processed / totalKeys) * 100);
          job.updatedAt = new Date();
          this.translationJobs.set(job.id, job);
        } catch (error) {
          this.logger.error(`Failed to translate ${key} to ${targetLocale}: ${error.message}`);
        }
      }
    }

    job.status = 'completed';
    job.progress = 100;
    job.completedAt = new Date();
    job.updatedAt = new Date();
    this.translationJobs.set(job.id, job);

    this.eventEmitter.emit('translation.job.completed', { jobId: job.id });
  }

  // ============ Quality Assurance ============

  async runQualityChecks(filters?: {
    localeCode?: string;
    namespace?: string;
    status?: string;
  }): Promise<{
    total: number;
    passed: number;
    failed: number;
    issues: QualityIssue[];
  }> {
    const query = this.translationRepository.createQueryBuilder('t')
      .leftJoinAndSelect('t.locale', 'locale')
      .leftJoinAndSelect('t.translation_key', 'translationKey');

    if (filters?.localeCode) query.andWhere('locale.code = :localeCode', { localeCode: filters.localeCode });
    if (filters?.namespace) query.andWhere('translationKey.namespace = :namespace', { namespace: filters.namespace });
    if (filters?.status) query.andWhere('t.status = :status', { status: filters.status });

    const translations = await query.getMany();
    const issues: QualityIssue[] = [];

    for (const t of translations) {
      const checks = await this.runQualityCheck(t);
      issues.push(...checks);
    }

    return {
      total: translations.length,
      passed: issues.filter(i => i.severity === 'info').length,
      failed: issues.filter(i => i.severity !== 'info').length,
      issues,
    };
  }

  private async runQualityCheck(translation: Translation): Promise<QualityIssue[]> {
    const issues: QualityIssue[] = [];

    // Check for empty translation
    if (!translation.value.trim()) {
      issues.push({
        translationId: translation.id,
        type: 'empty',
        severity: 'error',
        message: 'Translation is empty',
        suggestion: 'Provide a translation value',
      });
    }

    // Check length ratio
    const sourceTranslation = translation.translation_key
      ? await this.translationRepository.createQueryBuilder('source')
          .innerJoinAndSelect('source.locale', 'locale')
          .where('source.translation_key_id = :keyId', { keyId: translation.translation_key_id })
          .andWhere('locale.code = :localeCode', { localeCode: 'en' })
          .getOne()
      : null;

    if (sourceTranslation) {
      const ratio = translation.value.length / sourceTranslation.value.length;
      if (ratio > 3 || ratio < 0.3) {
        issues.push({
          translationId: translation.id,
          type: 'length_ratio',
          severity: 'warning',
          message: `Translation length ratio is ${ratio.toFixed(2)} (expected 0.3-3.0)`,
          suggestion: 'Review translation for completeness or verbosity',
        });
      }
    }

    // Check placeholders
    if (translation.translation_key?.placeholders && translation.translation_key.placeholders.length > 0) {
      const targetPlaceholders = this.extractPlaceholders(translation.value);
      for (const placeholder of translation.translation_key.placeholders) {
        if (!targetPlaceholders.includes(placeholder.name)) {
          issues.push({
            translationId: translation.id,
            type: 'missing_placeholder',
            severity: 'error',
            message: `Missing placeholder: ${placeholder.name}`,
            suggestion: `Include placeholder {${placeholder.name}} in translation`,
          });
        }
      }
    }

    // Check HTML/markdown consistency
    if (this.hasMarkdown(sourceTranslation?.value) !== this.hasMarkdown(translation.value)) {
      issues.push({
        translationId: translation.id,
        type: 'formatting_mismatch',
        severity: 'warning',
        message: 'Markdown/formatting differs from source',
        suggestion: 'Ensure formatting matches source',
      });
    }

    return issues;
  }

  private extractPlaceholders(text: string): string[] {
    const matches = text.match(/\{(\w+)\}/g);
    return matches ? matches.map(m => m.slice(1, -1)) : [];
  }

  private hasMarkdown(text?: string): boolean {
    if (!text) return false;
    return /[*_`#\[\]()]/.test(text);
  }

  // ============ Statistics ============

  async getTranslationStats(filters?: {
    organizationId?: string;
    localeCode?: string;
    namespace?: string;
  }): Promise<{
    total: number;
    byStatus: Record<string, number>;
    bySource: Record<string, number>;
    byLocale: Record<string, number>;
    completionRate: number;
    averageQuality: number;
  }> {
    const query = this.translationRepository.createQueryBuilder('t')
      .leftJoinAndSelect('t.locale', 'locale')
      .leftJoinAndSelect('t.translation_key', 'translationKey');

    if (filters?.organizationId) query.andWhere('t.organization_id = :organizationId', { organizationId: filters.organizationId });
    if (filters?.localeCode) query.andWhere('locale.code = :localeCode', { localeCode: filters.localeCode });
    if (filters?.namespace) query.andWhere('translationKey.namespace = :namespace', { namespace: filters.namespace });

    const translations = await query.getMany();

    const byStatus: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    const byLocale: Record<string, number> = {};
    let totalQuality = 0;

    for (const t of translations) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      const source = t.is_machine_translated ? TranslationSource.MACHINE : TranslationSource.MANUAL;
      const localeCode = t.locale?.code || 'unknown';
      const qualityScore = { low: 40, medium: 65, high: 85, verified: 100 }[t.quality] || 0;
      bySource[source] = (bySource[source] || 0) + 1;
      byLocale[localeCode] = (byLocale[localeCode] || 0) + 1;
      totalQuality += qualityScore;
    }

    const approved = byStatus['approved'] || 0;
    const completionRate = translations.length > 0 ? (approved / translations.length) * 100 : 0;
    const averageQuality = translations.length > 0 ? totalQuality / translations.length : 0;

    return {
      total: translations.length,
      byStatus,
      bySource,
      byLocale,
      completionRate,
      averageQuality,
    };
  }
}

interface MachineTranslationProvider {
  name: string;
  translate: (request: any) => Promise<any>;
  supportedLanguages: string[];
  priority: number;
  enabled: boolean;
}

export interface QualityIssue {
  translationId: string;
  type: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  suggestion: string;
}
