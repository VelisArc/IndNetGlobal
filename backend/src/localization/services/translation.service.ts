import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { createHash, createHmac } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Translation } from '../entities/translation.entity';
import { TranslationKey } from '../entities/translation-key.entity';
import { Locale } from '../entities/locale.entity';
import { LocalizationProject } from '../entities/localization-project.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { TranslationStatus, TranslationQuality } from '../entities/translation.entity';
import { TranslationKeyStatus } from '../entities/translation-key.entity';

export interface TranslationRequest {
  project_id: string;
  locale_id: string;
  translation_key_id: string;
  value: string;
  translated_by?: string;
  context_data?: Record<string, any>;
  is_machine_translated?: boolean;
  machine_provider?: string;
  machine_confidence?: number;
}

export interface BulkTranslationRequest {
  project_id: string;
  locale_id: string;
  translations: Array<{
    translation_key_id: string;
    value: string;
    is_machine_translated?: boolean;
    machine_provider?: string;
    machine_confidence?: number;
  }>;
}

export interface MachineTranslationRequest {
  project_id: string;
  source_locale_id: string;
  target_locale_id: string;
  translation_key_ids?: string[];
  provider: 'google' | 'deepl' | 'azure' | 'aws' | 'libretranslate';
  api_key?: string;
  region?: string;
  glossary_id?: string;
  auto_approve?: boolean;
  confidence_threshold?: number;
}

export interface TranslationReviewRequest {
  translation_id: string;
  action: 'approve' | 'reject' | 'request_changes';
  reviewer_id: string;
  review_notes?: string;
}

export interface TranslationSearchFilters {
  project_id?: string;
  locale_id?: string;
  status?: TranslationStatus[];
  quality?: TranslationQuality[];
  is_machine_translated?: boolean;
  needs_update?: boolean;
  search?: string; // Search in key or value
  date_from?: Date;
  date_to?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(
    @InjectRepository(Translation)
    private readonly translationRepo: Repository<Translation>,
    @InjectRepository(TranslationKey)
    private readonly keyRepo: Repository<TranslationKey>,
    @InjectRepository(Locale)
    private readonly localeRepo: Repository<Locale>,
    @InjectRepository(LocalizationProject)
    private readonly projectRepo: Repository<LocalizationProject>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Translation CRUD ====================

  async createTranslation(organizationId: string, data: TranslationRequest): Promise<Translation> {
    const project = await this.projectRepo.findOneBy({ id: data.project_id, organization_id: organizationId });
    if (!project) throw new Error('Project not found');

    const locale = await this.localeRepo.findOneBy({ id: data.locale_id, organization_id: organizationId });
    if (!locale) throw new Error('Locale not found');

    const key = await this.keyRepo.findOneBy({ id: data.translation_key_id, project_id: data.project_id, organization_id: organizationId });
    if (!key) throw new Error('Translation key not found');

    // Check if translation already exists
    const existing = await this.translationRepo.findOne({
      where: {
        project_id: data.project_id,
        locale_id: data.locale_id,
        translation_key_id: data.translation_key_id,
        organization_id: organizationId,
      },
    });

    if (existing) {
      // Create new version
      return this.createTranslationVersion(organizationId, existing.id, data);
    }

    const translation = this.translationRepo.create({
      organization_id: organizationId,
      project_id: data.project_id,
      locale_id: data.locale_id,
      translation_key_id: data.translation_key_id,
      value: data.value,
      status: data.is_machine_translated ? TranslationStatus.MACHINE_TRANSLATED : TranslationStatus.DRAFT,
      quality: TranslationQuality.MEDIUM,
      is_machine_translated: data.is_machine_translated || false,
      machine_translation_provider: data.machine_provider,
      machine_translation_confidence: data.machine_confidence,
      translated_by: data.translated_by,
      context_data: data.context_data,
      version: 1,
    });

    const saved = await this.translationRepo.save(translation);
    await this.updateKeyStatus(organizationId, data.translation_key_id);
    this.eventEmitter.emit('localization.translation.created', { translation: saved });
    return saved;
  }

  async createTranslationVersion(organizationId: string, translationId: string, data: TranslationRequest): Promise<Translation> {
    const current = await this.translationRepo.findOneBy({ id: translationId, organization_id: organizationId });
    if (!current) throw new Error('Translation not found');

    const newVersion = this.translationRepo.create({
      organization_id: organizationId,
      project_id: current.project_id,
      locale_id: current.locale_id,
      translation_key_id: current.translation_key_id,
      value: data.value,
      status: data.is_machine_translated ? TranslationStatus.MACHINE_TRANSLATED : TranslationStatus.DRAFT,
      quality: TranslationQuality.MEDIUM,
      is_machine_translated: data.is_machine_translated || false,
      machine_translation_provider: data.machine_provider,
      machine_translation_confidence: data.machine_confidence,
      translated_by: data.translated_by,
      context_data: data.context_data,
      version: current.version + 1,
      previous_version_id: current.id,
    });

    const saved = await this.translationRepo.save(newVersion);
    await this.updateKeyStatus(organizationId, current.translation_key_id);
    this.eventEmitter.emit('localization.translation.version_created', { translation: saved, previousVersion: current.version });
    return saved;
  }

  async getTranslations(organizationId: string, filters: TranslationSearchFilters = {}): Promise<{ items: Translation[]; total: number }> {
    const { project_id, locale_id, status, quality, is_machine_translated, needs_update, search, date_from, date_to, page = 1, limit = 50 } = filters;
    const qb = this.translationRepo.createQueryBuilder('translation')
      .where('translation.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('translation.translation_key', 'key')
      .leftJoinAndSelect('translation.locale', 'locale')
      .leftJoinAndSelect('translation.translator', 'translator')
      .leftJoinAndSelect('translation.reviewer', 'reviewer');

    if (project_id) qb.andWhere('translation.project_id = :project_id', { project_id });
    if (locale_id) qb.andWhere('translation.locale_id = :locale_id', { locale_id });
    if (status?.length) qb.andWhere('translation.status IN (:...status)', { status });
    if (quality?.length) qb.andWhere('translation.quality IN (:...quality)', { quality });
    if (is_machine_translated !== undefined) qb.andWhere('translation.is_machine_translated = :is_machine_translated', { is_machine_translated });
    if (needs_update) qb.andWhere('translation.status = :needs_update_status', { needs_update_status: TranslationStatus.NEEDS_UPDATE });
    if (date_from) qb.andWhere('translation.created_at >= :date_from', { date_from });
    if (date_to) qb.andWhere('translation.created_at <= :date_to', { date_to });
    if (search) {
      qb.andWhere('(translation.value ILIKE :search OR key.key ILIKE :search)', { search: `%${search}%` });
    }

    qb.orderBy('translation.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getTranslationById(organizationId: string, translationId: string): Promise<Translation | null> {
    return this.translationRepo.findOne({
      where: { id: translationId, organization_id: organizationId },
      relations: ['translation_key', 'locale', 'project', 'translator', 'reviewer', 'previous_version'],
    });
  }

  async updateTranslation(
    organizationId: string,
    translationId: string,
    data: Partial<Pick<Translation,
      | 'value' | 'status' | 'quality' | 'context_data' | 'review_notes' | 'metadata'
      | 'is_machine_translated' | 'machine_translation_provider' | 'machine_translation_confidence'
    >>,
  ): Promise<Translation> {
    const translation = await this.getTranslationById(organizationId, translationId);
    if (!translation) throw new Error('Translation not found');

    Object.assign(translation, data);
    const saved = await this.translationRepo.save(translation);
    await this.updateKeyStatus(organizationId, translation.translation_key_id);
    this.eventEmitter.emit('localization.translation.updated', { translation: saved });
    return saved;
  }

  async deleteTranslation(organizationId: string, translationId: string): Promise<void> {
    const translation = await this.getTranslationById(organizationId, translationId);
    if (!translation) throw new Error('Translation not found');

    await this.translationRepo.remove(translation);
    await this.updateKeyStatus(organizationId, translation.translation_key_id);
    this.eventEmitter.emit('localization.translation.deleted', { translationId });
  }

  // ==================== Bulk Operations ====================

  async bulkCreateTranslations(organizationId: string, data: BulkTranslationRequest): Promise<{ created: number; updated: number; errors: string[] }> {
    let created = 0;
    let updated = 0;
    const errors: string[] = [];

    for (const t of data.translations) {
      try {
        const existing = await this.translationRepo.findOne({
          where: {
            project_id: data.project_id,
            locale_id: data.locale_id,
            translation_key_id: t.translation_key_id,
            organization_id: organizationId,
          },
        });

        if (existing) {
          await this.updateTranslation(organizationId, existing.id, {
            value: t.value,
            status: t.is_machine_translated ? TranslationStatus.MACHINE_TRANSLATED : TranslationStatus.DRAFT,
            is_machine_translated: t.is_machine_translated || false,
            machine_translation_provider: t.machine_provider,
            machine_translation_confidence: t.machine_confidence,
          });
          updated++;
        } else {
          await this.createTranslation(organizationId, {
            project_id: data.project_id,
            locale_id: data.locale_id,
            translation_key_id: t.translation_key_id,
            value: t.value,
            is_machine_translated: t.is_machine_translated,
            machine_provider: t.machine_provider,
            machine_confidence: t.machine_confidence,
          });
          created++;
        }
      } catch (error) {
        errors.push(`${t.translation_key_id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    return { created, updated, errors };
  }

  // ==================== Machine Translation ====================

  async machineTranslate(organizationId: string, request: MachineTranslationRequest): Promise<{
    translated: number;
    skipped: number;
    errors: string[];
    translations: Array<{
      translation_key_id: string;
      value: string;
      confidence: number;
    }>;
  }> {
    const project = await this.projectRepo.findOneBy({ id: request.project_id, organization_id: organizationId });
    if (!project) throw new Error('Project not found');

    const sourceLocale = await this.localeRepo.findOneBy({ id: request.source_locale_id, organization_id: organizationId });
    if (!sourceLocale) throw new Error('Source locale not found');

    const targetLocale = await this.localeRepo.findOneBy({ id: request.target_locale_id, organization_id: organizationId });
    if (!targetLocale) throw new Error('Target locale not found');

    // Get keys to translate
    let keys = await this.keyRepo.find({
      where: {
        project_id: request.project_id,
        organization_id: organizationId,
        status: TranslationKeyStatus.ACTIVE,
      },
    });

    if (request.translation_key_ids?.length) {
      keys = keys.filter(k => request.translation_key_ids!.includes(k.id));
    }

    // Get existing source translations
    const sourceTranslations = await this.translationRepo.find({
      where: {
        project_id: request.project_id,
        locale_id: request.source_locale_id,
        organization_id: organizationId,
        status: In([TranslationStatus.APPROVED, TranslationStatus.MACHINE_TRANSLATED]),
      },
    });

    const sourceMap = new Map(sourceTranslations.map(t => [t.translation_key_id, t.value]));

    // Filter keys that have source translations
    const keysWithSource = keys.filter(k => sourceMap.has(k.id));
    const skipped = keys.length - keysWithSource.length;

    // Perform machine translation
    const results: Array<{ translation_key_id: string; value: string; confidence: number }> = [];
    const errors: string[] = [];

    for (const key of keysWithSource) {
      try {
        const sourceText = sourceMap.get(key.id)!;
        const { translatedText, confidence } = await this.callMachineTranslation(
          sourceText,
          sourceLocale.code,
          targetLocale.code,
          request.provider,
          request.api_key,
          request.region,
        );

        results.push({
          translation_key_id: key.id,
          value: translatedText,
          confidence,
        });
      } catch (error) {
        errors.push(`${key.id}: ${error instanceof Error ? error.message : 'Translation failed'}`);
      }
    }

    // Save translations if auto_approve or confidence meets threshold
    const threshold = request.confidence_threshold || 80;
    let saved = 0;

    if (request.auto_approve) {
      const toSave = results.filter(r => r.confidence >= threshold);
      const bulkResult = await this.bulkCreateTranslations(organizationId, {
        project_id: request.project_id,
        locale_id: request.target_locale_id,
        translations: toSave.map(r => ({
          translation_key_id: r.translation_key_id,
          value: r.value,
          is_machine_translated: true,
          machine_provider: request.provider,
          machine_confidence: r.confidence,
        })),
      });
      saved = bulkResult.created + bulkResult.updated;
      errors.push(...bulkResult.errors);
    }

    return {
      translated: results.length,
      skipped,
      errors,
      translations: results,
    };
  }

  private async callMachineTranslation(
    text: string,
    sourceLang: string,
    targetLang: string,
    provider: string,
    apiKey?: string,
    region?: string,
  ): Promise<{ translatedText: string; confidence: number }> {
    const normalizedProvider = provider.toLowerCase();
    const validLanguage = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i;
    if (!validLanguage.test(sourceLang) || !validLanguage.test(targetLang)) {
      throw new Error('Source and target languages must use valid locale codes');
    }
    if (sourceLang.toLowerCase() === targetLang.toLowerCase()) {
      return { translatedText: text, confidence: 100 };
    }

    let translatedText: string;
    switch (normalizedProvider) {
      case 'google': {
        if (!apiKey?.trim()) throw new Error('Google Translate API key is required');
        const response = await axios.post(
          'https://translation.googleapis.com/language/translate/v2',
          { q: text, source: sourceLang, target: targetLang, format: 'text' },
          { headers: { 'X-Goog-Api-Key': apiKey }, timeout: 15000 },
        );
        translatedText = response.data?.data?.translations?.[0]?.translatedText;
        break;
      }
      case 'deepl': {
        if (!apiKey?.trim()) throw new Error('DeepL API key is required');
        const host = apiKey.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
        const response = await axios.post(
          `https://${host}/v2/translate`,
          { text: [text], source_lang: sourceLang.toUpperCase(), target_lang: targetLang.toUpperCase() },
          { headers: { Authorization: `DeepL-Auth-Key ${apiKey}` }, timeout: 15000 },
        );
        translatedText = response.data?.translations?.[0]?.text;
        break;
      }
      case 'azure': {
        if (!apiKey?.trim()) throw new Error('Azure Translator API key is required');
        if (!region?.trim()) throw new Error('Azure Translator region is required');
        const query = new URLSearchParams({ 'api-version': '3.0', from: sourceLang, to: targetLang });
        const response = await axios.post(
          `https://api.cognitive.microsofttranslator.com/translate?${query.toString()}`,
          [{ Text: text }],
          {
            headers: {
              'Ocp-Apim-Subscription-Key': apiKey,
              'Ocp-Apim-Subscription-Region': region,
            },
            timeout: 15000,
          },
        );
        translatedText = response.data?.[0]?.translations?.[0]?.text;
        break;
      }
      case 'libretranslate': {
        const configuredUrl = process.env.LIBRETRANSLATE_URL;
        if (!configuredUrl) throw new Error('LIBRETRANSLATE_URL must be configured for LibreTranslate');
        const baseUrl = new URL(configuredUrl);
        const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);
        if (baseUrl.protocol !== 'https:' && !(baseUrl.protocol === 'http:' && isLoopback)) {
          throw new Error('LibreTranslate must use HTTPS (HTTP is allowed only for a loopback service)');
        }
        const endpoint = new URL('translate', baseUrl.toString().replace(/\/?$/, '/'));
        const response = await axios.post(
          endpoint.toString(),
          {
            q: text,
            source: sourceLang,
            target: targetLang,
            format: 'text',
            ...(apiKey ? { api_key: apiKey } : {}),
          },
          { timeout: 15000 },
        );
        translatedText = response.data?.translatedText;
        break;
      }
      case 'aws': {
        translatedText = await this.translateWithAws(text, sourceLang, targetLang, region);
        break;
      }
      default:
        throw new Error(`Unsupported machine translation provider: ${provider}`);
    }

    if (typeof translatedText !== 'string' || !translatedText.trim()) {
      throw new Error(`${provider} returned an empty or invalid translation response`);
    }

    // These providers do not return calibrated translation-quality confidence.
    // Zero keeps automatic approval disabled until a reviewer confirms quality.
    return { translatedText, confidence: 0 };
  }

  private async translateWithAws(
    text: string,
    sourceLang: string,
    targetLang: string,
    requestedRegion?: string,
  ): Promise<string> {
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    const sessionToken = process.env.AWS_SESSION_TOKEN;
    const region = requestedRegion || process.env.AWS_REGION;
    if (!accessKeyId || !secretAccessKey || !region) {
      throw new Error('AWS Translate requires AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and a region');
    }
    if (!/^[a-z]{2}(?:-gov)?-[a-z]+-\d$/i.test(region)) {
      throw new Error('AWS Translate region is invalid');
    }

    const suffix = region.startsWith('cn-') ? 'amazonaws.com.cn' : 'amazonaws.com';
    const host = `translate.${region}.${suffix}`;
    const target = 'AWSShineFrontendService_20170701.TranslateText';
    const payload = JSON.stringify({
      Text: text,
      SourceLanguageCode: sourceLang,
      TargetLanguageCode: targetLang,
    });
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const headers: Record<string, string> = {
      'content-type': 'application/x-amz-json-1.1',
      host,
      'x-amz-date': amzDate,
      'x-amz-target': target,
    };
    if (sessionToken) headers['x-amz-security-token'] = sessionToken;
    const headerNames = Object.keys(headers).sort();
    const canonicalHeaders = headerNames.map((name) => `${name}:${headers[name].trim()}\n`).join('');
    const signedHeaders = headerNames.join(';');
    const canonicalRequest = [
      'POST',
      '/',
      '',
      canonicalHeaders,
      signedHeaders,
      createHash('sha256').update(payload, 'utf8').digest('hex'),
    ].join('\n');
    const scope = `${dateStamp}/${region}/translate/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      createHash('sha256').update(canonicalRequest, 'utf8').digest('hex'),
    ].join('\n');
    const hmac = (key: string | Buffer, value: string) => createHmac('sha256', key).update(value, 'utf8').digest();
    const signingKey = hmac(
      hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), 'translate'),
      'aws4_request',
    );
    const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const response = await axios.post(`https://${host}/`, payload, {
      headers: { ...headers, Authorization: authorization },
      timeout: 15000,
    });
    return response.data?.TranslatedText;
  }

  // ==================== Translation Review ====================

  async reviewTranslation(organizationId: string, request: TranslationReviewRequest): Promise<Translation> {
    const translation = await this.getTranslationById(organizationId, request.translation_id);
    if (!translation) throw new Error('Translation not found');

    const reviewer = await this.userRepo.findOneBy({ id: request.reviewer_id });
    if (!reviewer) throw new Error('Reviewer not found');

    switch (request.action) {
      case 'approve':
        translation.status = TranslationStatus.APPROVED;
        translation.quality = TranslationQuality.VERIFIED;
        translation.reviewed_by = request.reviewer_id;
        translation.reviewed_at = new Date();
        translation.review_notes = request.review_notes;
        break;
      case 'reject':
        translation.status = TranslationStatus.REJECTED;
        translation.reviewed_by = request.reviewer_id;
        translation.reviewed_at = new Date();
        translation.review_notes = request.review_notes;
        break;
      case 'request_changes':
        translation.status = TranslationStatus.DRAFT;
        translation.reviewed_by = request.reviewer_id;
        translation.reviewed_at = new Date();
        translation.review_notes = request.review_notes;
        break;
    }

    const saved = await this.translationRepo.save(translation);
    await this.updateKeyStatus(organizationId, translation.translation_key_id);
    this.eventEmitter.emit('localization.translation.reviewed', { translation: saved, action: request.action });
    return saved;
  }

  async bulkReviewTranslations(
    organizationId: string,
    reviews: Array<TranslationReviewRequest>,
  ): Promise<{ reviewed: number; errors: string[] }> {
    let reviewed = 0;
    const errors: string[] = [];

    for (const review of reviews) {
      try {
        await this.reviewTranslation(organizationId, review);
        reviewed++;
      } catch (error) {
        errors.push(`${review.translation_id}: ${error instanceof Error ? error.message : 'Review failed'}`);
      }
    }

    return { reviewed, errors };
  }

  // ==================== Quality & Validation ====================

  async validateTranslation(organizationId: string, translationId: string): Promise<{
    valid: boolean;
    errors: Array<{ rule: string; message: string }>;
    warnings: Array<{ rule: string; message: string }>;
  }> {
    const translation = await this.getTranslationById(organizationId, translationId);
    if (!translation) throw new Error('Translation not found');

    const key = await this.keyRepo.findOneBy({ id: translation.translation_key_id, organization_id: organizationId });
    if (!key) throw new Error('Translation key not found');

    const errors: Array<{ rule: string; message: string }> = [];
    const warnings: Array<{ rule: string; message: string }> = [];

    // Run validation rules
    if (key.validation_rules) {
      for (const rule of key.validation_rules) {
        const result = this.applyValidationRule(translation.value, rule);
        if (!result.valid) {
          errors.push({ rule: rule.type, message: result.message || rule.message });
        }
      }
    }

    // Check placeholders
    if (key.placeholders?.length) {
      for (const placeholder of key.placeholders) {
        const regex = new RegExp(`\\{\\s*${placeholder.name}\\s*\\}`, 'g');
        const matches = translation.value.match(regex);
        if (placeholder.required && (!matches || matches.length === 0)) {
          errors.push({ rule: 'placeholder', message: `Required placeholder '${placeholder.name}' not found in translation` });
        }
      }
    }

    // Check for untranslated text (same as source)
    if (key.base_value && translation.value === key.base_value.value) {
      warnings.push({ rule: 'untranslated', message: 'Translation is identical to source text' });
    }

    // Check length
    if (key.base_value) {
      const ratio = translation.value.length / Math.max(key.base_value.value.length, 1);
      if (ratio > 3) {
        warnings.push({ rule: 'length', message: 'Translation is significantly longer than source' });
      } else if (ratio < 0.3) {
        warnings.push({ rule: 'length', message: 'Translation is significantly shorter than source' });
      }
    }

    // Save validation results
    const validationResults = [
      ...errors.map(e => ({ rule: e.rule, passed: false, message: e.message, timestamp: new Date() })),
      ...warnings.map(w => ({ rule: w.rule, passed: true, message: w.message, timestamp: new Date() })),
    ];

    await this.translationRepo.update(translationId, { validation_results: validationResults });

    return { valid: errors.length === 0, errors, warnings };
  }

  private applyValidationRule(value: string, rule: any): { valid: boolean; message?: string } {
    switch (rule.type) {
      case 'max_length':
        return { valid: value.length <= (rule.config.max as number), message: `Max length ${rule.config.max} exceeded` };
      case 'min_length':
        return { valid: value.length >= (rule.config.min as number), message: `Min length ${rule.config.min} not met` };
      case 'regex':
        return { valid: new RegExp(rule.config.pattern as string).test(value), message: `Pattern ${rule.config.pattern} not matched` };
      case 'no_html':
        return { valid: !/<[^>]*>/.test(value), message: 'HTML tags not allowed' };
      case 'custom':
        return { valid: true };
      default:
        return { valid: true };
    }
  }

  async getTranslationQualityReport(organizationId: string, projectId: string): Promise<{
    total: number;
    by_status: Record<TranslationStatus, number>;
    by_quality: Record<TranslationQuality, number>;
    avg_confidence: number;
    machine_translated: number;
    needs_review: number;
    validation_pass_rate: number;
  }> {
    const translations = await this.translationRepo.find({
      where: { project_id: projectId, organization_id: organizationId },
    });

    const byStatus: Record<TranslationStatus, number> = {} as any;
    const byQuality: Record<TranslationQuality, number> = {} as any;

    let totalConfidence = 0;
    let confidenceCount = 0;
    let machineTranslated = 0;
    let needsReview = 0;
    let validationPassed = 0;
    let validationTotal = 0;

    for (const t of translations) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      byQuality[t.quality] = (byQuality[t.quality] || 0) + 1;

      if (t.machine_translation_confidence !== null && t.machine_translation_confidence !== undefined) {
        totalConfidence += t.machine_translation_confidence;
        confidenceCount++;
      }
      if (t.is_machine_translated) machineTranslated++;
      if (t.status === TranslationStatus.PENDING_REVIEW || t.status === TranslationStatus.NEEDS_UPDATE) needsReview++;

      if (t.validation_results?.length) {
        validationTotal++;
        const passed = t.validation_results.filter(v => v.passed).length;
        if (passed === t.validation_results.length) validationPassed++;
      }
    }

    return {
      total: translations.length,
      by_status: byStatus,
      by_quality: byQuality,
      avg_confidence: confidenceCount > 0 ? totalConfidence / confidenceCount : 0,
      machine_translated: machineTranslated,
      needs_review: needsReview,
      validation_pass_rate: validationTotal > 0 ? validationPassed / validationTotal : 1,
    };
  }

  // ==================== Helper ====================

  private async updateKeyStatus(organizationId: string, keyId: string): Promise<void> {
    const translations = await this.translationRepo.findBy({
      translation_key_id: keyId,
      organization_id: organizationId,
    });

    if (translations.length === 0) {
      await this.keyRepo.update(keyId, { status: TranslationKeyStatus.ACTIVE });
      return;
    }

    const hasApproved = translations.some(t => t.status === TranslationStatus.APPROVED);
    const hasPending = translations.some(t => t.status === TranslationStatus.PENDING_REVIEW);
    const hasRejected = translations.some(t => t.status === TranslationStatus.REJECTED);
    const allApproved = translations.every(t => t.status === TranslationStatus.APPROVED);

    let newStatus = TranslationKeyStatus.ACTIVE;
    if (hasPending) newStatus = TranslationKeyStatus.PENDING_REVIEW;
    else if (hasRejected && !hasApproved) newStatus = TranslationKeyStatus.ACTIVE; // Keep active if rejected but others approved

    await this.keyRepo.update(keyId, { status: newStatus });
  }
}
