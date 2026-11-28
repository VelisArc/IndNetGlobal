import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import axios from 'axios';
import { createHash, createHmac } from 'crypto';
import {
  Locale,
  LocaleStatus,
  TranslationKey,
  ContentType,
  Translation,
  TranslationStatus,
  TranslationSource,
  PluralCategory,
  TranslationMemory,
  Glossary,
  GlossaryEntry,
  TranslationProject,
  ProjectStatus,
  TranslationTask,
  LocalizationFile,
  FileFormat,
  MachineTranslationJob,
  QualityRule,
  LocalizationAnalytics,
} from '../entities/localization.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';

interface TranslationFilters {
  organizationId: string;
  projectId?: string;
  localeId?: string;
  namespace?: string;
  context?: string;
  contentType?: ContentType;
  status?: TranslationStatus;
  translatorId?: string;
  search?: string;
}

@Injectable()
export class LocalizationService {
  private readonly logger = new Logger(LocalizationService.name);

  constructor(
    @InjectRepository(Locale)
    private readonly localeRepo: Repository<Locale>,
    @InjectRepository(TranslationKey)
    private readonly keyRepo: Repository<TranslationKey>,
    @InjectRepository(Translation)
    private readonly translationRepo: Repository<Translation>,
    @InjectRepository(TranslationMemory)
    private readonly memoryRepo: Repository<TranslationMemory>,
    @InjectRepository(Glossary)
    private readonly glossaryRepo: Repository<Glossary>,
    @InjectRepository(GlossaryEntry)
    private readonly glossaryEntryRepo: Repository<GlossaryEntry>,
    @InjectRepository(TranslationProject)
    private readonly projectRepo: Repository<TranslationProject>,
    @InjectRepository(TranslationTask)
    private readonly taskRepo: Repository<TranslationTask>,
    @InjectRepository(LocalizationFile)
    private readonly fileRepo: Repository<LocalizationFile>,
    @InjectRepository(MachineTranslationJob)
    private readonly mtJobRepo: Repository<MachineTranslationJob>,
    @InjectRepository(QualityRule)
    private readonly qualityRuleRepo: Repository<QualityRule>,
    @InjectRepository(LocalizationAnalytics)
    private readonly analyticsRepo: Repository<LocalizationAnalytics>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Locale Management
  // ============================================================

  async createLocale(
    dto: {
      code: string;
      name: string;
      nativeName?: string;
      parentCode?: string;
      description?: string;
      isDefault?: boolean;
      isRtl?: boolean;
      dateFormat?: any;
      numberFormat?: any;
      currencyFormat?: any;
      pluralRules?: any;
      calendar?: any;
      units?: any;
      addressFormat?: string[];
      nameFormat?: any;
      phoneFormat?: any;
      metadata?: Record<string, any>;
    },
    actorId: string,
    organizationId: string,
  ): Promise<Locale> {
    const existing = await this.localeRepo.findOne({
      where: { organization_id: organizationId, code: dto.code },
    });
    if (existing) throw new ConflictException('Locale with this code already exists');

    if (dto.parentCode) {
      const parent = await this.localeRepo.findOne({
        where: { organization_id: organizationId, code: dto.parentCode },
      });
      if (!parent) throw new NotFoundException('Parent locale not found');
    }

    if (dto.isDefault) {
      await this.localeRepo.update({ organization_id: organizationId, is_default: true }, { is_default: false });
    }

    const locale = this.localeRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: LocaleStatus.ACTIVE,
    });

    const saved = await this.localeRepo.save(locale);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'locale.create',
      resource_type: 'locale',
      resource_id: saved.id,
      metadata: { code: saved.code, name: saved.name },
    });

    return saved;
  }

  async getLocale(organizationId: string, id: string): Promise<Locale> {
    const locale = await this.localeRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['parent'],
    });
    if (!locale) throw new NotFoundException('Locale not found');
    return locale;
  }

  async getLocaleByCode(organizationId: string, code: string): Promise<Locale> {
    const locale = await this.localeRepo.findOne({
      where: { code, organization_id: organizationId },
    });
    if (!locale) throw new NotFoundException('Locale not found');
    return locale;
  }

  async listLocales(organizationId: string, status?: LocaleStatus): Promise<Locale[]> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    return this.localeRepo.find({ where, order: { is_default: 'DESC', code: 'ASC' } });
  }

  async updateLocale(
    organizationId: string,
    id: string,
    dto: Partial<any>,
    actorId: string,
  ): Promise<Locale> {
    const locale = await this.getLocale(organizationId, id);

    const allowedFields = [
      'name', 'native_name', 'description', 'status', 'is_default', 'is_rtl',
      'date_format', 'number_format', 'currency_format', 'plural_rules',
      'calendar', 'units', 'address_format', 'name_format', 'phone_format',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (locale as any)[key] = dto[key];
    }

    if (dto.is_default) {
      await this.localeRepo.update({ organization_id: organizationId, is_default: true }, { is_default: false });
    }

    locale.updated_at = new Date();
    const saved = await this.localeRepo.save(locale);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'locale.update',
      resource_type: 'locale',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteLocale(organizationId: string, id: string, actorId: string): Promise<void> {
    const locale = await this.getLocale(organizationId, id);

    // Check for translations
    const translationCount = await this.translationRepo.count({
      where: { locale_id: id, organization_id: organizationId },
    });
    if (translationCount > 0) {
      throw new BadRequestException('Cannot delete locale with existing translations');
    }

    await this.localeRepo.remove(locale);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'locale.delete',
      resource_type: 'locale',
      resource_id: id,
    });
  }

  // ============================================================
  // Translation Key Management
  // ============================================================

  async createTranslationKey(
    dto: {
      key: string;
      namespace?: string;
      context?: string;
      contentType?: ContentType;
      description?: string;
      sourceText?: Record<string, string>;
      placeholders?: any[];
      constraints?: any;
      contextInfo?: any;
      isTranslatable?: boolean;
      isPlural?: boolean;
      pluralForms?: Record<PluralCategory, string>;
      priority?: number;
      tags?: string[];
    },
    actorId: string,
    organizationId: string,
  ): Promise<TranslationKey> {
    const existing = await this.keyRepo.findOne({
      where: { organization_id: organizationId, key: dto.key },
    });
    if (existing) throw new ConflictException('Translation key already exists');

    const translationKey = this.keyRepo.create({
      ...dto,
      organization_id: organizationId,
      source_text: dto.sourceText || {},
      placeholders: dto.placeholders || [],
      constraints: dto.constraints || {},
      context_info: dto.contextInfo || { screenshots: [], related_keys: [], notes: '' },
      is_translatable: dto.isTranslatable ?? true,
      is_plural: dto.isPlural || false,
      plural_forms: dto.pluralForms || {},
      priority: dto.priority || 0,
      tags: dto.tags || [],
    });

    return this.keyRepo.save(translationKey);
  }

  async getTranslationKey(organizationId: string, id: string): Promise<TranslationKey> {
    const key = await this.keyRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!key) throw new NotFoundException('Translation key not found');
    return key;
  }

  async listTranslationKeys(filters: TranslationFilters, page = 1, limit = 50): Promise<{ items: TranslationKey[]; total: number }> {
    const { organizationId, projectId, localeId, namespace, context, contentType, status, search } = filters;

    const where: any = { organization_id: organizationId };
    if (namespace) where.namespace = namespace;
    if (context) where.context = context;
    if (contentType) where.content_type = contentType;

    const qb = this.keyRepo.createQueryBuilder('tk').where(where);

    if (projectId) {
      qb.andWhere(
        `tk.id IN (
          SELECT task.translation_key_id
          FROM l10n_translation_tasks task
          WHERE task.project_id = :projectId
            AND task.organization_id = :organizationId
        )`,
        { projectId, organizationId },
      );
    }

    if (search) {
      qb.andWhere('(tk.key ILIKE :search OR tk.description ILIKE :search)', { search: `%${search}%` });
    }

    if (localeId && status) {
      qb.leftJoin('tk.translations', 't', 't.locale_id = :localeId', { localeId });
      qb.andWhere('t.status = :status', { status });
    }

    qb.orderBy('tk.priority', 'DESC').addOrderBy('tk.key', 'ASC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async bulkCreateTranslationKeys(
    keys: Array<{
      key: string;
      namespace?: string;
      context?: string;
      contentType?: ContentType;
      description?: string;
      sourceText?: Record<string, string>;
    }>,
    actorId: string,
    organizationId: string,
  ): Promise<{ created: number; skipped: number; errors: string[] }> {
    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const keyData of keys) {
      try {
        const existing = await this.keyRepo.findOne({
          where: { organization_id: organizationId, key: keyData.key },
        });
        if (existing) {
          skipped++;
          continue;
        }

        await this.createTranslationKey(keyData, actorId, organizationId);
        created++;
      } catch (error) {
        errors.push(`${keyData.key}: ${error.message}`);
      }
    }

    return { created, skipped, errors };
  }

  // ============================================================
  // Translation Management
  // ============================================================

  async createTranslation(
    dto: {
      translationKeyId: string;
      localeId: string;
      text: string;
      pluralForms?: Record<PluralCategory, string>;
      status?: TranslationStatus;
      source?: TranslationSource;
      contextData?: Record<string, any>;
    },
    actorId: string,
    organizationId: string,
  ): Promise<Translation> {
    const key = await this.getTranslationKey(organizationId, dto.translationKeyId);
    const locale = await this.getLocaleByCode(organizationId, ''); // Will need localeId lookup

    // Check existing
    const existing = await this.translationRepo.findOne({
      where: { translation_key_id: dto.translationKeyId, locale_id: dto.localeId, organization_id: organizationId },
    });
    if (existing) throw new ConflictException('Translation already exists');

    // Run quality checks
    const qualityChecks = await this.runQualityChecks(key, locale, dto.text, organizationId);

    const translation = this.translationRepo.create({
      ...dto,
      status: dto.status || TranslationStatus.PENDING,
      source: dto.source || TranslationSource.MANUAL,
      translator_id: actorId,
      quality_score: this.calculateQualityScore(qualityChecks),
      quality_checks: qualityChecks,
      organization_id: organizationId,
    });

    const saved = await this.translationRepo.save(translation);

    // Update translation memory
    await this.updateTranslationMemory(key, locale, dto.text, dto.source || TranslationSource.MANUAL, organizationId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'translation.create',
      resource_type: 'translation',
      resource_id: saved.id,
      metadata: { key_id: dto.translationKeyId, locale_id: dto.localeId, status: dto.status },
    });

    return saved;
  }

  async getTranslation(organizationId: string, id: string): Promise<Translation> {
    const translation = await this.translationRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['translationKey', 'locale', 'translator', 'reviewer'],
    });
    if (!translation) throw new NotFoundException('Translation not found');
    return translation;
  }

  async getTranslationByKeyAndLocale(
    organizationId: string,
    keyId: string,
    localeId: string,
  ): Promise<Translation> {
    const translation = await this.translationRepo.findOne({
      where: { translation_key_id: keyId, locale_id: localeId, organization_id: organizationId },
      relations: ['translationKey', 'locale'],
    });
    if (!translation) throw new NotFoundException('Translation not found');
    return translation;
  }

  async listTranslations(
    filters: TranslationFilters,
    page = 1,
    limit = 50,
  ): Promise<{ items: Translation[]; total: number }> {
    const { organizationId, projectId, localeId, namespace, context, contentType, status, translatorId, search } = filters;

    const where: any = { organization_id: organizationId };
    if (localeId) where.locale_id = localeId;
    if (status) where.status = status;
    if (translatorId) where.translator_id = translatorId;

    const qb = this.translationRepo.createQueryBuilder('t')
      .leftJoinAndSelect('t.translationKey', 'tk')
      .leftJoinAndSelect('t.locale', 'l')
      .where(where);

    if (projectId) {
      qb.andWhere(`t.translation_key_id IN (
        SELECT task.translation_key_id
        FROM l10n_translation_tasks task
        WHERE task.project_id = :projectId AND task.organization_id = :organizationId
      )`, { projectId, organizationId });
    }

    if (namespace) qb.andWhere('tk.namespace = :namespace', { namespace });
    if (context) qb.andWhere('tk.context = :context', { context });
    if (contentType) qb.andWhere('tk.content_type = :contentType', { contentType });
    if (search) {
      qb.andWhere('(t.text ILIKE :search OR tk.key ILIKE :search)', { search: `%${search}%` });
    }

    qb.orderBy('t.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateTranslation(
    organizationId: string,
    id: string,
    dto: {
      text?: string;
      pluralForms?: Record<PluralCategory, string>;
      status?: TranslationStatus;
      contextData?: Record<string, any>;
    },
    actorId: string,
  ): Promise<Translation> {
    const translation = await this.getTranslation(organizationId, id);

    const oldText = translation.text;
    const oldVersion = translation.version;

    if (dto.text !== undefined) translation.text = dto.text;
    if (dto.pluralForms !== undefined) translation.plural_forms = dto.pluralForms;
    if (dto.status !== undefined) translation.status = dto.status;
    if (dto.contextData !== undefined) translation.context_data = dto.contextData;

    translation.version += 1;
    translation.previous_version_id = translation.id;
    translation.updated_at = new Date();

    // Re-run quality checks if text changed
    if (dto.text && dto.text !== oldText) {
      const qualityChecks = await this.runQualityChecks(
        translation.translationKey,
        translation.locale,
        dto.text,
        organizationId,
      );
      translation.quality_score = this.calculateQualityScore(qualityChecks);
      translation.quality_checks = qualityChecks;
    }

    const saved = await this.translationRepo.save(translation);

    // Update translation memory
    await this.updateTranslationMemory(
      translation.translationKey,
      translation.locale,
      translation.text,
      translation.source,
      organizationId,
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'translation.update',
      resource_type: 'translation',
      resource_id: id,
      metadata: { old_version: oldVersion, new_version: translation.version },
    });

    return saved;
  }

  async approveTranslation(
    organizationId: string,
    id: string,
    actorId: string,
    comments?: string,
  ): Promise<Translation> {
    const translation = await this.getTranslation(organizationId, id);

    translation.status = TranslationStatus.APPROVED;
    translation.reviewer_id = actorId;
    translation.reviewed_at = new Date();
    translation.review_comments = comments;

    return this.translationRepo.save(translation);
  }

  async rejectTranslation(
    organizationId: string,
    id: string,
    actorId: string,
    comments: string,
  ): Promise<Translation> {
    const translation = await this.getTranslation(organizationId, id);

    translation.status = TranslationStatus.REJECTED;
    translation.reviewer_id = actorId;
    translation.reviewed_at = new Date();
    translation.review_comments = comments;

    return this.translationRepo.save(translation);
  }

  // ============================================================
  // Translation Memory
  // ============================================================

  private async updateTranslationMemory(
    key: TranslationKey,
    locale: Locale,
    targetText: string,
    source: TranslationSource,
    organizationId: string,
  ): Promise<void> {
    const sourceText = key.source_text?.[locale.code] || '';
    if (!sourceText) return;

    const sourceHash = this.generateHash(sourceText);

    let memory = await this.memoryRepo.findOne({
      where: {
        organization_id: organizationId,
        source_locale_id: locale.id,
        target_locale_id: locale.id, // Simplified - would need source locale
        source_hash: sourceHash,
      },
    });

    if (memory) {
      memory.usage_count += 1;
      memory.last_used_at = new Date();
      if (memory.similarity < 100) {
        memory.similarity = 100;
        memory.target_text = targetText;
      }
    } else {
      memory = this.memoryRepo.create({
        translation_key_id: key.id,
        source_locale_id: locale.id, // Simplified
        target_locale_id: locale.id, // Simplified
        source_text: sourceText,
        target_text: targetText,
        source_hash: sourceHash,
        source,
        similarity: 100,
        organization_id: organizationId,
      });
    }

    await this.memoryRepo.save(memory);
  }

  async searchTranslationMemory(
    organizationId: string,
    sourceLocaleId: string,
    targetLocaleId: string,
    sourceText: string,
    threshold = 70,
    limit = 10,
  ): Promise<TranslationMemory[]> {
    // In production, use full-text search or vector similarity
    // For now, simple query
    return this.memoryRepo.find({
      where: {
        organization_id: organizationId,
        source_locale_id: sourceLocaleId,
        target_locale_id: targetLocaleId,
      },
      order: { similarity: 'DESC' },
      take: limit,
    });
  }

  async getTranslationMemoryEntries(
    organizationId: string,
    sourceLocaleId?: string,
    targetLocaleId?: string,
    page = 1,
    limit = 50,
  ): Promise<{ items: TranslationMemory[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (sourceLocaleId) where.source_locale_id = sourceLocaleId;
    if (targetLocaleId) where.target_locale_id = targetLocaleId;

    const [items, total] = await this.memoryRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  // ============================================================
  // Glossary Management
  // ============================================================

  async createGlossary(
    dto: {
      name: string;
      description?: string;
      sourceLocaleId: string;
      targetLocaleIds?: string[];
      isCaseSensitive?: boolean;
      isTranslatable?: boolean;
    },
    actorId: string,
    organizationId: string,
  ): Promise<Glossary> {
    const glossary = this.glossaryRepo.create({
      ...dto,
      target_locale_ids: dto.targetLocaleIds || [],
      is_case_sensitive: dto.isCaseSensitive || false,
      is_translatable: dto.isTranslatable ?? true,
      organization_id: organizationId,
      created_by_id: actorId,
    });

    return this.glossaryRepo.save(glossary);
  }

  async addGlossaryEntry(
    glossaryId: string,
    dto: {
      sourceTerm: string;
      sourceDefinition?: string;
      translations: Record<string, { term: string; definition?: string; notes?: string; status: TranslationStatus }>;
      metadata?: any;
    },
    organizationId: string,
  ): Promise<GlossaryEntry> {
    const existing = await this.glossaryEntryRepo.findOne({
      where: { glossary_id: glossaryId, source_term: dto.sourceTerm },
    });
    if (existing) throw new ConflictException('Glossary entry already exists');

    const entry = this.glossaryEntryRepo.create({
      ...dto,
      glossary_id: glossaryId,
      organization_id: organizationId,
    });

    return this.glossaryEntryRepo.save(entry);
  }

  async getGlossaryEntries(
    organizationId: string,
    glossaryId: string,
    targetLocaleId?: string,
  ): Promise<GlossaryEntry[]> {
    const entries = await this.glossaryEntryRepo.find({
      where: { glossary_id: glossaryId, organization_id: organizationId },
    });

    if (targetLocaleId) {
      return entries.map(e => ({
        ...e,
        translations: { [targetLocaleId]: e.translations[targetLocaleId] },
      }));
    }

    return entries;
  }

  // ============================================================
  // Translation Projects
  // ============================================================

  async createTranslationProject(
    dto: {
      name: string;
      description?: string;
      sourceLocaleId: string;
      targetLocaleId: string;
      scope?: any;
      workflow?: any;
      startDate?: Date;
      dueDate?: Date;
      projectManagerId?: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<TranslationProject> {
    const [sourceLocale, targetLocale] = await Promise.all([
      this.localeRepo.findOne({ where: { id: dto.sourceLocaleId, organization_id: organizationId } }),
      this.localeRepo.findOne({ where: { id: dto.targetLocaleId, organization_id: organizationId } }),
    ]);
    if (!sourceLocale || !targetLocale) throw new NotFoundException('Source or target locale not found');
    if (sourceLocale.id === targetLocale.id || sourceLocale.code.toLowerCase() === targetLocale.code.toLowerCase()) {
      throw new BadRequestException('Source and target locales must differ');
    }
    if (!dto.name?.trim()) throw new BadRequestException('Project name is required');

    const project = this.projectRepo.create({
      ...dto,
      scope: dto.scope || { namespaces: [], contexts: [], content_types: [], key_patterns: [], excluded_keys: [] },
      workflow: dto.workflow || { steps: [], auto_advance: false, require_approval: true },
      organization_id: organizationId,
      project_manager_id: dto.projectManagerId || actorId,
      status: ProjectStatus.PLANNING,
      progress: { total_keys: 0, translated: 0, reviewed: 0, approved: 0, percentage: 0 },
    });

    const saved = await this.projectRepo.save(project);

    // Create tasks for matching keys
    await this.createProjectTasks(saved.id, organizationId);

    return saved;
  }

  private async createProjectTasks(projectId: string, organizationId: string): Promise<void> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) return;

    const where: any = { organization_id: organizationId, is_translatable: true };
    if (project.scope?.namespaces?.length) where.namespace = In(project.scope.namespaces);
    if (project.scope?.contexts?.length) where.context = In(project.scope.contexts);
    if (project.scope?.content_types?.length) where.content_type = In(project.scope.content_types);

    let keys = await this.keyRepo.find({ where, order: { created_at: 'ASC' }, take: 10001 });
    if (keys.length > 10000) throw new BadRequestException('Project scope exceeds 10,000 translation keys');
    if (project.scope?.key_patterns?.length) {
      keys = keys.filter((key) => project.scope.key_patterns.some((pattern) =>
        pattern.endsWith('*') ? key.key.startsWith(pattern.slice(0, -1)) : key.key === pattern,
      ));
    }
    if (project.scope?.excluded_keys?.length) {
      const excluded = new Set(project.scope.excluded_keys);
      keys = keys.filter((key) => !excluded.has(key.key));
    }

    for (const key of keys) {
      const existingTranslation = await this.translationRepo.findOne({
        where: { translation_key_id: key.id, locale_id: project.target_locale_id, organization_id: organizationId },
      });

      if (!existingTranslation || existingTranslation.status === TranslationStatus.PENDING) {
        await this.taskRepo.save({
          project_id: projectId,
          translation_key_id: key.id,
          assignee_id: project.project_manager_id,
          task_type: 'translation',
          organization_id: organizationId,
          status: 'pending',
        });
      }
    }

    // Update project progress
    await this.updateProjectProgress(projectId, organizationId);
  }

  async getTranslationProject(organizationId: string, id: string): Promise<TranslationProject> {
    const project = await this.projectRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['sourceLocale', 'targetLocale', 'projectManager'],
    });
    if (!project) throw new NotFoundException('Translation project not found');
    return project;
  }

  async listTranslationProjects(organizationId: string, status?: ProjectStatus): Promise<any[]> {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    const projects = await this.projectRepo.find({
      where,
      relations: ['sourceLocale', 'targetLocale'],
      order: { created_at: 'DESC' },
    });
    return projects.map((project) => {
      const total = Number(project.progress?.total_keys || 0);
      const translated = Number(project.progress?.translated || 0);
      const approved = Number(project.progress?.approved || 0);
      return {
        ...project,
        key: project.id,
        type: 'translation',
        base_locale_id: project.source_locale_id,
        target_locale_id: project.target_locale_id,
        base_locale: project.sourceLocale,
        target_locale: project.targetLocale,
        completion_percentage: total > 0 ? (translated / total) * 100 : 0,
        total_keys: total,
        translated_keys: translated,
        approved_keys: approved,
        pending_review_keys: Math.max(0, translated - approved),
        needs_update_keys: Math.max(0, total - translated),
      };
    });
  }

  async getDashboard(organizationId: string) {
    const [projects, locales, totalKeys, totalTranslations, tasks] = await Promise.all([
      this.projectRepo.find({
        where: { organization_id: organizationId },
        relations: ['sourceLocale', 'targetLocale'],
        order: { created_at: 'DESC' },
      }),
      this.listLocales(organizationId),
      this.keyRepo.count({ where: { organization_id: organizationId } }),
      this.translationRepo.count({ where: { organization_id: organizationId } }),
      this.taskRepo.find({
        where: { organization_id: organizationId },
        relations: ['project'],
        order: { updated_at: 'DESC' },
        take: 10,
      }),
    ]);

    const dashboardProjects = projects.map((project) => {
      const total = Number(project.progress?.total_keys || 0);
      const translated = Number(project.progress?.translated || 0);
      const reviewed = Number(project.progress?.reviewed || 0);
      const approved = Number(project.progress?.approved || 0);
      const completion = total > 0 ? (translated / total) * 100 : 0;
      return {
        ...project,
        key: project.id,
        type: 'translation',
        completion_percentage: completion,
        total_keys: total,
        translated_keys: translated,
        approved_keys: approved,
        pending_review_keys: Math.max(0, reviewed - approved),
        needs_update_keys: Math.max(0, total - translated),
        base_locale: project.sourceLocale,
        target_locale: project.targetLocale,
      };
    });
    const now = new Date();
    const projectsNeedingAttention = dashboardProjects.filter((project) =>
      project.status === ProjectStatus.ON_HOLD ||
      (project.due_date && new Date(project.due_date) < now && project.status !== ProjectStatus.COMPLETED),
    );

    return {
      total_projects: projects.length,
      active_projects: projects.filter((project) =>
        project.status === ProjectStatus.IN_PROGRESS || project.status === ProjectStatus.REVIEW,
      ).length,
      total_locales: locales.length,
      total_keys: totalKeys,
      total_translations: totalTranslations,
      avg_completion: dashboardProjects.length
        ? dashboardProjects.reduce((sum, project) => sum + project.completion_percentage, 0) / dashboardProjects.length
        : 0,
      projects_needing_attention: projectsNeedingAttention,
      recent_activity: tasks.map((task) => ({
        type: task.task_type,
        project_id: task.project_id,
        project_name: task.project?.name || 'Translation project',
        details: `Task ${task.status}`,
        timestamp: (task.updated_at || task.created_at).toISOString(),
      })),
    };
  }

  async updateProjectProgress(projectId: string, organizationId: string): Promise<void> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId, organization_id: organizationId },
      relations: ['sourceLocale', 'targetLocale'],
    });
    if (!project) throw new NotFoundException('Translation project not found');

    const tasks = await this.taskRepo.find({ where: { project_id: projectId, organization_id: project.organization_id } });
    const taskKeyIds = new Set(tasks.map((task) => task.translation_key_id));
    const translations = await this.translationRepo.find({
      where: {
        organization_id: project.organization_id,
        locale_id: project.target_locale_id,
      },
    });

    const totalKeys = tasks.length;
    const projectTranslations = translations.filter((translation) => taskKeyIds.has(translation.translation_key_id));
    const translated = new Set(projectTranslations.map((translation) => translation.translation_key_id)).size;
    const reviewed = new Set(projectTranslations.filter((translation) => [TranslationStatus.REVIEW, TranslationStatus.APPROVED, TranslationStatus.PUBLISHED].includes(translation.status)).map((translation) => translation.translation_key_id)).size;
    const approved = new Set(projectTranslations.filter((translation) => [TranslationStatus.APPROVED, TranslationStatus.PUBLISHED].includes(translation.status)).map((translation) => translation.translation_key_id)).size;

    project.progress = {
      total_keys: totalKeys,
      translated,
      reviewed,
      approved,
      percentage: totalKeys > 0 ? (approved / totalKeys) * 100 : 0,
    };

    if (project.progress.percentage === 100 && project.status !== ProjectStatus.COMPLETED) {
      project.status = ProjectStatus.COMPLETED;
      project.completed_date = new Date();
    }

    await this.projectRepo.save(project);
  }

  // ============================================================
  // Machine Translation
  // ============================================================

  async createMachineTranslationJob(
    dto: {
      projectId: string;
      sourceLocaleId: string;
      targetLocaleId: string;
      engine: string;
      engineConfig?: Record<string, any>;
      scope?: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<MachineTranslationJob> {
    const project = await this.getTranslationProject(organizationId, dto.projectId);
    const [sourceLocale, targetLocale] = await Promise.all([
      this.localeRepo.findOne({ where: { id: dto.sourceLocaleId, organization_id: organizationId } }),
      this.localeRepo.findOne({ where: { id: dto.targetLocaleId, organization_id: organizationId } }),
    ]);
    if (!sourceLocale || !targetLocale) throw new NotFoundException('Source or target locale not found');
    if (sourceLocale.id === targetLocale.id || sourceLocale.code.toLowerCase() === targetLocale.code.toLowerCase()) {
      throw new BadRequestException('Source and target locales must differ');
    }
    const engine = dto.engine.trim().toLowerCase();
    if (!['google', 'azure', 'aws', 'deepl', 'libretranslate'].includes(engine)) {
      throw new BadRequestException('Unsupported machine translation provider');
    }
    const namespaces = Array.isArray(dto.scope?.namespaces)
      ? dto.scope.namespaces.filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, 100)
      : [];
    const keyPatterns = Array.isArray(dto.scope?.key_patterns)
      ? dto.scope.key_patterns.filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 120).slice(0, 100)
      : [];

    const job = this.mtJobRepo.create({
      project_id: project.id,
      source_locale_id: sourceLocale.id,
      target_locale_id: targetLocale.id,
      engine,
      // Provider credentials are configured by the server and must never be stored in or returned from job records.
      engine_config: {},
      scope: { namespaces, key_patterns: keyPatterns },
      organization_id: organizationId,
      status: 'pending',
    });

    const saved = await this.mtJobRepo.save(job);

    // Run asynchronously
    this.executeMachineTranslation(saved.id, organizationId, actorId).catch((err) =>
      this.logger.error(`Machine translation job ${saved.id} failed: ${err instanceof Error ? err.message : 'unknown error'}`),
    );

    return saved;
  }

  private async executeMachineTranslation(jobId: string, organizationId: string, actorId: string): Promise<void> {
    const job = await this.mtJobRepo.findOne({
      where: { id: jobId, organization_id: organizationId },
      relations: ['project', 'sourceLocale', 'targetLocale'],
    });
    if (!job) return;

    job.status = 'running';
    job.started_at = new Date();
    await this.mtJobRepo.save(job);

    try {
      const projectTasks = await this.taskRepo.find({
        where: { project_id: job.project_id, organization_id: organizationId },
        select: ['translation_key_id'],
      });
      const taskKeyIds = [...new Set(projectTasks.map((task) => task.translation_key_id))];
      const keyWhere: Record<string, any> = {
        organization_id: organizationId,
        is_translatable: true,
        id: taskKeyIds.length ? In(taskKeyIds) : In(['00000000-0000-0000-0000-000000000000']),
      };
      if (job.scope?.namespaces?.length) keyWhere.namespace = In(job.scope.namespaces);
      const keyCount = await this.keyRepo.count({ where: keyWhere });
      if (keyCount > 10000) throw new BadRequestException('Translation job exceeds 10,000 keys; narrow the job scope');
      let keys = await this.keyRepo.find({ where: keyWhere, order: { created_at: 'ASC' }, take: 10000 });
      if (job.scope?.key_patterns?.length) {
        keys = keys.filter((key) => job.scope.key_patterns.some((pattern) =>
          pattern.endsWith('*') ? key.key.startsWith(pattern.slice(0, -1)) : key.key === pattern,
        ));
      }
      job.total_keys = keys.length;
      await this.mtJobRepo.save(job);

      for (const key of keys) {
        try {
          const source = await this.translationRepo.findOne({
            where: {
              organization_id: organizationId,
              translation_key_id: key.id,
              locale_id: job.source_locale_id,
              status: In([TranslationStatus.APPROVED, TranslationStatus.PUBLISHED]),
            },
          });
          if (!source) {
            job.processed_keys++;
            continue;
          }

          const existing = await this.translationRepo.findOne({
            where: { organization_id: organizationId, translation_key_id: key.id, locale_id: job.target_locale_id },
          });
          if (existing) {
            job.processed_keys++;
            continue;
          }

          const text = await this.translatePreservingPlaceholders(
            source.text,
            job.sourceLocale.code,
            job.targetLocale.code,
            job.engine,
          );
          const pluralForms: Record<string, string> = {};
          for (const [category, form] of Object.entries(source.plural_forms || {})) {
            if (typeof form === 'string' && form.trim()) {
              pluralForms[category] = await this.translatePreservingPlaceholders(
                form,
                job.sourceLocale.code,
                job.targetLocale.code,
                job.engine,
              );
            }
          }

          await this.translationRepo.save(this.translationRepo.create({
            organization_id: organizationId,
            translation_key_id: key.id,
            locale_id: job.target_locale_id,
            text,
            plural_forms: Object.keys(pluralForms).length ? pluralForms as any : null,
            status: TranslationStatus.PENDING,
            source: TranslationSource.MACHINE,
            quality_score: 0,
            quality_checks: [],
            translator_id: actorId,
            context_data: { machine_provider: job.engine, machine_job_id: job.id },
            version: 1,
          }));
        } catch (error) {
          job.failed_keys++;
          this.logger.warn(`Machine translation failed for key ${key.id} using ${job.engine}: ${error instanceof Error ? error.message : 'provider error'}`);
        }

        job.processed_keys++;
        if (job.processed_keys % 10 === 0 || job.processed_keys === keys.length) {
          await this.mtJobRepo.save(job);
        }
      }

      job.status = 'completed';
      job.error_message = job.failed_keys ? `${job.failed_keys} key(s) failed. Check server logs for provider details.` : null;
      job.completed_at = new Date();
      await this.updateProjectProgress(job.project_id, organizationId);
    } catch (error) {
      job.status = 'failed';
      job.error_message = error instanceof BadRequestException
        ? error.message
        : 'Machine translation job failed. Check server logs for details.';
      job.completed_at = new Date();
    }

    await this.mtJobRepo.save(job);
  }

  private async translatePreservingPlaceholders(text: string, sourceLocale: string, targetLocale: string, engine: string): Promise<string> {
    const matches = [...text.matchAll(/\{\{[^{}]+\}\}|\{[^{}]+\}|%\d*\$?[sdif]|:[A-Za-z_]\w*/g)];
    const placeholders = matches.map((match, index) => ({ token: `ZXQMTTOKEN${index}QXZ`, value: match[0] }));
    let protectedText = text;
    for (const placeholder of placeholders) protectedText = protectedText.replace(placeholder.value, placeholder.token);
    let translated = await this.callMachineTranslationProvider(protectedText, sourceLocale, targetLocale, engine);
    for (const placeholder of placeholders) {
      const occurrences = translated.match(new RegExp(placeholder.token, 'gi')) || [];
      if (occurrences.length !== 1) throw new Error('Provider changed a protected placeholder; translation was not saved');
      translated = translated.replace(new RegExp(placeholder.token, 'i'), placeholder.value);
    }
    return translated;
  }

  private async callMachineTranslationProvider(text: string, sourceLocale: string, targetLocale: string, engine: string): Promise<string> {
    if (!text.trim()) return text;
    if (text.length > 10000) throw new BadRequestException('Translation text exceeds the 10,000 character provider limit');
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i.test(sourceLocale) || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i.test(targetLocale)) {
      throw new BadRequestException('Locale codes are invalid for machine translation');
    }
    if (sourceLocale.toLowerCase() === targetLocale.toLowerCase()) return text;

    let translated: unknown;
    switch (engine) {
      case 'google': {
        const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
        if (!apiKey) throw new Error('GOOGLE_TRANSLATE_API_KEY is not configured');
        const response = await axios.post('https://translation.googleapis.com/language/translate/v2',
          { q: text, source: sourceLocale, target: targetLocale, format: 'text' },
          { headers: { 'X-Goog-Api-Key': apiKey }, timeout: 15000 });
        translated = response.data?.data?.translations?.[0]?.translatedText;
        break;
      }
      case 'deepl': {
        const apiKey = process.env.DEEPL_API_KEY;
        if (!apiKey) throw new Error('DEEPL_API_KEY is not configured');
        const host = apiKey.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
        const response = await axios.post(`https://${host}/v2/translate`,
          { text: [text], source_lang: sourceLocale.toUpperCase(), target_lang: targetLocale.toUpperCase() },
          { headers: { Authorization: `DeepL-Auth-Key ${apiKey}` }, timeout: 15000 });
        translated = response.data?.translations?.[0]?.text;
        break;
      }
      case 'azure': {
        const apiKey = process.env.AZURE_TRANSLATOR_KEY;
        const region = process.env.AZURE_TRANSLATOR_REGION;
        if (!apiKey || !region) throw new Error('AZURE_TRANSLATOR_KEY and AZURE_TRANSLATOR_REGION must be configured');
        const query = new URLSearchParams({ 'api-version': '3.0', from: sourceLocale, to: targetLocale });
        const response = await axios.post(`https://api.cognitive.microsofttranslator.com/translate?${query}`,
          [{ Text: text }],
          { headers: { 'Ocp-Apim-Subscription-Key': apiKey, 'Ocp-Apim-Subscription-Region': region }, timeout: 15000 });
        translated = response.data?.[0]?.translations?.[0]?.text;
        break;
      }
      case 'aws': {
        translated = await this.translateWithAws(text, sourceLocale, targetLocale);
        break;
      }
      case 'libretranslate': {
        const configuredUrl = process.env.LIBRETRANSLATE_URL;
        if (!configuredUrl) throw new Error('LIBRETRANSLATE_URL is not configured');
        const baseUrl = new URL(configuredUrl);
        const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);
        if (baseUrl.protocol !== 'https:' && !(baseUrl.protocol === 'http:' && loopback)) {
          throw new Error('LibreTranslate must use HTTPS, except for a local loopback service');
        }
        const endpoint = new URL('translate', `${baseUrl.toString().replace(/\/?$/, '/')}`);
        const response = await axios.post(endpoint.toString(), {
          q: text, source: sourceLocale, target: targetLocale, format: 'text',
          ...(process.env.LIBRETRANSLATE_API_KEY ? { api_key: process.env.LIBRETRANSLATE_API_KEY } : {}),
        }, { timeout: 15000 });
        translated = response.data?.translatedText;
        break;
      }
      default:
        throw new BadRequestException(`Unsupported machine translation provider: ${engine}`);
    }
    if (typeof translated !== 'string' || !translated.trim()) throw new Error(`${engine} returned an invalid response`);
    return translated;
  }

  private async translateWithAws(text: string, sourceLocale: string, targetLocale: string): Promise<string> {
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    const sessionToken = process.env.AWS_SESSION_TOKEN;
    const region = process.env.AWS_REGION;
    if (!accessKeyId || !secretAccessKey || !region) throw new Error('AWS Translate credentials and AWS_REGION are not configured');
    if (!/^[a-z]{2}(?:-gov)?-[a-z]+-\d$/i.test(region)) throw new Error('AWS_REGION is invalid');

    const host = `translate.${region}.${region.startsWith('cn-') ? 'amazonaws.com.cn' : 'amazonaws.com'}`;
    const payload = JSON.stringify({ Text: text, SourceLanguageCode: sourceLocale, TargetLanguageCode: targetLocale });
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const headers: Record<string, string> = {
      'content-type': 'application/x-amz-json-1.1', host, 'x-amz-date': amzDate,
      'x-amz-target': 'AWSShineFrontendService_20170701.TranslateText',
    };
    if (sessionToken) headers['x-amz-security-token'] = sessionToken;
    const names = Object.keys(headers).sort();
    const canonicalHeaders = names.map(name => `${name}:${headers[name].trim()}\n`).join('');
    const signedHeaders = names.join(';');
    const canonicalRequest = ['POST', '/', '', canonicalHeaders, signedHeaders, createHash('sha256').update(payload).digest('hex')].join('\n');
    const scope = `${dateStamp}/${region}/translate/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, createHash('sha256').update(canonicalRequest).digest('hex')].join('\n');
    const hmac = (key: string | Buffer, value: string) => createHmac('sha256', key).update(value).digest();
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), 'translate'), 'aws4_request');
    const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const response = await axios.post(`https://${host}/`, payload, { headers: { ...headers, Authorization: authorization }, timeout: 15000 });
    return response.data?.TranslatedText;
  }

  async getMachineTranslationJob(organizationId: string, id: string): Promise<MachineTranslationJob> {
    const job = await this.mtJobRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['project', 'sourceLocale', 'targetLocale'],
    });
    if (!job) throw new NotFoundException('MT job not found');
    job.engine_config = {};
    return job;
  }

  // ============================================================
  // File Import/Export
  // ============================================================

  async importLocalizationFile(
    dto: {
      localeId: string;
      namespace: string;
      format: FileFormat;
      filePath: string;
      fileSizeBytes: number;
      content: string;
    },
    actorId: string,
    organizationId: string,
  ): Promise<LocalizationFile> {
    const locale = await this.getLocaleByCode(organizationId, ''); // Need locale lookup

    const contentHash = this.generateHash(dto.content);

    const file = this.fileRepo.create({
      ...dto,
      content_hash: contentHash,
      key_count: 0,
      translated_count: 0,
      organization_id: organizationId,
      uploaded_by_id: actorId,
      status: 'imported',
    });

    const saved = await this.fileRepo.save(file);

    // Parse and import
    await this.parseAndImportFile(saved.id, dto.content, dto.format, organizationId);

    return saved;
  }

  private async parseAndImportFile(
    fileId: string,
    content: string,
    format: FileFormat,
    organizationId: string,
  ): Promise<void> {
    // In production, parse based on format (JSON, YAML, PO, XLIFF, etc.)
    // For now, simulate
    const file = await this.fileRepo.findOne({ where: { id: fileId } });
    if (file) {
      file.key_count = 100;
      file.translated_count = 80;
      file.status = 'synced';
      file.synced_at = new Date();
      await this.fileRepo.save(file);
    }
  }

  async exportLocalizationFile(
    organizationId: string,
    localeId: string,
    namespace: string,
    format: FileFormat,
  ): Promise<{ content: string; fileName: string }> {
    const translations = await this.translationRepo.find({
      where: { locale_id: localeId, organization_id: organizationId },
      relations: ['translationKey'],
    });

    const filtered = translations.filter(t => t.translationKey.namespace === namespace);

    // Generate content based on format
    let content = '';
    const locale = await this.getLocaleByCode(organizationId, '');

    switch (format) {
      case FileFormat.JSON:
        const jsonObj: Record<string, string> = {};
        for (const t of filtered) {
          jsonObj[t.translationKey.key] = t.text;
        }
        content = JSON.stringify(jsonObj, null, 2);
        break;
      case FileFormat.CSV:
        content = 'key,text\n';
        for (const t of filtered) {
          content += `"${t.translationKey.key}","${t.text.replace(/"/g, '""')}"\n`;
        }
        break;
      default:
        content = JSON.stringify(filtered.map(t => ({ key: t.translationKey.key, text: t.text })), null, 2);
    }

    return {
      content,
      fileName: `${namespace}.${format}`,
    };
  }

  // ============================================================
  // Quality Assurance
  // ============================================================

  private async runQualityChecks(
    key: TranslationKey,
    locale: Locale,
    text: string,
    organizationId: string,
  ): Promise<any[]> {
    const rules = await this.qualityRuleRepo.find({
      where: { organization_id: organizationId, is_active: true },
    });

    const checks = [];

    for (const rule of rules) {
      if (rule.locale_id && rule.locale_id !== locale.id) continue;

      let passed = true;
      let details = '';

      switch (rule.type) {
        case 'placeholder':
          // Check placeholders preserved
          const sourcePlaceholders = this.extractPlaceholders(key.source_text?.[locale.code] || '');
          const targetPlaceholders = this.extractPlaceholders(text);
          passed = sourcePlaceholders.every(p => targetPlaceholders.includes(p));
          details = passed ? 'All placeholders preserved' : `Missing placeholders: ${sourcePlaceholders.filter(p => !targetPlaceholders.includes(p)).join(', ')}`;
          break;

        case 'length':
          if (rule.configuration.max_length && text.length > rule.configuration.max_length) {
            passed = false;
            details = `Text exceeds max length of ${rule.configuration.max_length}`;
          }
          if (rule.configuration.min_length && text.length < rule.configuration.min_length) {
            passed = false;
            details = `Text below min length of ${rule.configuration.min_length}`;
          }
          break;

        case 'glossary':
          // Check glossary terms used correctly
          break;

        case 'consistency':
          // Check consistency with TM
          break;
      }

      checks.push({
        check: rule.name,
        passed,
        details,
        severity: rule.severity,
      });
    }

    return checks;
  }

  private extractPlaceholders(text: string): string[] {
    const matches = text.match(/\{\{[\w.]+\}\}/g) || [];
    return [...new Set(matches)];
  }

  private calculateQualityScore(checks: any[]): number {
    if (checks.length === 0) return 100;
    const passed = checks.filter(c => c.passed).length;
    return Math.round((passed / checks.length) * 100);
  }

  async getQualityRules(organizationId: string, localeId?: string): Promise<QualityRule[]> {
    const where: any = { organization_id: organizationId, is_active: true };
    if (localeId) where.locale_id = localeId;
    return this.qualityRuleRepo.find({ where });
  }

  // ============================================================
  // Analytics
  // ============================================================

  async computeDailyAnalytics(organizationId: string, date: Date): Promise<LocalizationAnalytics[]> {
    const locales = await this.localeRepo.find({ where: { organization_id: organizationId } });
    const results: LocalizationAnalytics[] = [];

    for (const locale of locales) {
      const keys = await this.keyRepo.count({ where: { organization_id: organizationId } });
      const translations = await this.translationRepo.find({
        where: { locale_id: locale.id, organization_id: organizationId },
      });

      const translated = translations.filter(t => t.status !== TranslationStatus.PENDING).length;
      const reviewed = translations.filter(t => t.status === TranslationStatus.REVIEW || t.status === TranslationStatus.APPROVED).length;
      const approved = translations.filter(t => t.status === TranslationStatus.APPROVED).length;
      const machineTranslated = translations.filter(t => t.source === TranslationSource.MT || t.source === TranslationSource.MACHINE).length;
      const humanTranslated = translations.filter(t => t.source === TranslationSource.MANUAL).length;

      const qualityScores = translations.map(t => t.quality_score).filter(s => s > 0);
      const avgQuality = qualityScores.length > 0 ? qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length : 0;

      const analytics = this.analyticsRepo.create({
        locale_id: locale.id,
        date,
        total_keys: keys,
        translated_keys: translated,
        reviewed_keys: reviewed,
        approved_keys: approved,
        translation_coverage: keys > 0 ? (translated / keys) * 100 : 0,
        review_coverage: translated > 0 ? (reviewed / translated) * 100 : 0,
        approval_rate: reviewed > 0 ? (approved / reviewed) * 100 : 0,
        avg_quality_score: avgQuality,
        machine_translated: machineTranslated,
        human_translated: humanTranslated,
        translation_velocity: 0, // Would calculate from daily diff
        organization_id: organizationId,
      });

      results.push(await this.analyticsRepo.save(analytics));
    }

    return results;
  }

  async getAnalytics(
    organizationId: string,
    dateFrom: Date,
    dateTo: Date,
    localeId?: string,
  ): Promise<LocalizationAnalytics[]> {
    const where: any = { organization_id: organizationId, date: Between(dateFrom, dateTo) };
    if (localeId) where.locale_id = localeId;
    return this.analyticsRepo.find({ where, order: { date: 'ASC' } });
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private generateHash(text: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(text).digest('hex');
  }

  async getTranslationCoverage(
    organizationId: string,
    localeId: string,
  ): Promise<{
    totalKeys: number;
    translatedKeys: number;
    coverage: number;
    byNamespace: Record<string, { total: number; translated: number; coverage: number }>;
    byContentType: Record<string, { total: number; translated: number; coverage: number }>;
  }> {
    const keys = await this.keyRepo.find({ where: { organization_id: organizationId } });
    const translations = await this.translationRepo.find({
      where: { locale_id: localeId, organization_id: organizationId },
    });

    const translatedKeyIds = new Set(translations.map(t => t.translation_key_id));
    const translated = keys.filter(k => translatedKeyIds.has(k.id)).length;

    const byNamespace: Record<string, any> = {};
    const byContentType: Record<string, any> = {};

    for (const key of keys) {
      const isTranslated = translatedKeyIds.has(key.id);

      if (!byNamespace[key.namespace || 'default']) {
        byNamespace[key.namespace || 'default'] = { total: 0, translated: 0 };
      }
      byNamespace[key.namespace || 'default'].total++;
      if (isTranslated) byNamespace[key.namespace || 'default'].translated++;

      if (!byContentType[key.content_type]) {
        byContentType[key.content_type] = { total: 0, translated: 0 };
      }
      byContentType[key.content_type].total++;
      if (isTranslated) byContentType[key.content_type].translated++;
    }

    // Calculate coverage percentages
    for (const ns of Object.keys(byNamespace)) {
      byNamespace[ns].coverage = byNamespace[ns].total > 0
        ? (byNamespace[ns].translated / byNamespace[ns].total) * 100
        : 0;
    }
    for (const ct of Object.keys(byContentType)) {
      byContentType[ct].coverage = byContentType[ct].total > 0
        ? (byContentType[ct].translated / byContentType[ct].total) * 100
        : 0;
    }

    return {
      totalKeys: keys.length,
      translatedKeys: translated,
      coverage: keys.length > 0 ? (translated / keys.length) * 100 : 0,
      byNamespace,
      byContentType,
    };
  }
}
