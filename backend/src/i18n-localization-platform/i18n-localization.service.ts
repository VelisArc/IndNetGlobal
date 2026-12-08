import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  LocaleEntity,
  LocaleStatus,
  TranslationEntity,
  TranslationStatus,
  TranslationSource,
  TranslationKeyEntity,
  TranslationNamespaceEntity,
  TranslationProjectEntity,
  LocaleTranslationEntity,
  TranslationMemoryEntity,
  GlossaryEntity,
  GlossaryTermEntity,
} from './entities/i18n.entity';
import { AuditService } from '../audit/audit.service';

function paginate(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class I18nLocalizationService {
  private readonly logger = new Logger(I18nLocalizationService.name);

  constructor(
    @InjectRepository(LocaleEntity)
    private readonly localeRepo: Repository<LocaleEntity>,
    @InjectRepository(TranslationKeyEntity)
    private readonly keyRepo: Repository<TranslationKeyEntity>,
    @InjectRepository(TranslationNamespaceEntity)
    private readonly namespaceRepo: Repository<TranslationNamespaceEntity>,
    @InjectRepository(TranslationProjectEntity)
    private readonly projectRepo: Repository<TranslationProjectEntity>,
    @InjectRepository(TranslationEntity)
    private readonly translationRepo: Repository<TranslationEntity>,
    @InjectRepository(LocaleTranslationEntity)
    private readonly localeTranslationRepo: Repository<LocaleTranslationEntity>,
    @InjectRepository(TranslationMemoryEntity)
    private readonly memoryRepo: Repository<TranslationMemoryEntity>,
    @InjectRepository(GlossaryEntity)
    private readonly glossaryRepo: Repository<GlossaryEntity>,
    @InjectRepository(GlossaryTermEntity)
    private readonly glossaryTermRepo: Repository<GlossaryTermEntity>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== LOCALE MANAGEMENT ====================

  async createLocale(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      nativeName?: string;
      fallbackCode?: string;
      formatting?: Record<string, any>;
      metadata?: Record<string, any>;
      isDefault?: boolean;
      isRtl?: boolean;
    },
  ): Promise<LocaleEntity> {
    const existing = await this.localeRepo.findOne({
      where: { organizationId, code: data.code },
    });
    if (existing) {
      throw new ConflictException(`Locale with code ${data.code} already exists`);
    }

    // If setting as default, unset current default
    if (data.isDefault) {
      await this.localeRepo
        .createQueryBuilder()
        .update(LocaleEntity)
        .set({ isDefault: false })
        .where('organizationId = :organizationId', { organizationId })
        .execute();
    }

    const locale = this.localeRepo.create({
      organizationId,
      ...data,
      status: LocaleStatus.ACTIVE,
      isDefault: data.isDefault || false,
      isRtl: data.isRtl || false,
    });

    const saved = await this.localeRepo.save(locale);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.locale.create',
      entityType: 'locale',
      entityId: saved.id,
      metadata: { code: saved.code, name: saved.name },
    });

    this.eventEmitter.emit('i18n.locale.created', { locale: saved, userId });

    return saved;
  }

  async getLocales(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: LocaleEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.localeRepo
      .createQueryBuilder('locale')
      .where('locale.organizationId = :organizationId', { organizationId })
      .andWhere('locale.deletedAt IS NULL');

    if (query.status) qb.andWhere('locale.status = :status', { status: query.status });
    if (query.isDefault !== undefined) qb.andWhere('locale.isDefault = :isDefault', { isDefault: query.isDefault });
    if (query.q) qb.andWhere('(locale.code ILIKE :q OR locale.name ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('locale.isDefault', 'DESC').addOrderBy('locale.code', 'ASC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getLocale(organizationId: string, id: string): Promise<LocaleEntity> {
    const locale = await this.localeRepo.findOne({
      where: { id, organizationId },
      relations: ['fallbackLocale'],
    });
    if (!locale) throw new NotFoundException('Locale not found');
    return locale;
  }

  async updateLocale(
    organizationId: string,
    id: string,
    userId: string,
    data: Partial<LocaleEntity>,
  ): Promise<LocaleEntity> {
    const locale = await this.getLocale(organizationId, id);

    // If setting as default, unset current default
    if (data.isDefault && !locale.isDefault) {
      await this.localeRepo
        .createQueryBuilder()
        .update(LocaleEntity)
        .set({ isDefault: false })
        .where('organizationId = :organizationId', { organizationId })
        .execute();
    }

    Object.assign(locale, data);
    const saved = await this.localeRepo.save(locale);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.locale.update',
      entityType: 'locale',
      entityId: saved.id,
      metadata: { changes: Object.keys(data) },
    });

    this.eventEmitter.emit('i18n.locale.updated', { locale: saved, userId });
    return saved;
  }

  async deleteLocale(organizationId: string, id: string, userId: string): Promise<void> {
    const locale = await this.getLocale(organizationId, id);

    if (locale.isDefault) {
      throw new BadRequestException('Cannot delete default locale. Set another locale as default first.');
    }

    locale.deletedAt = new Date();
    await this.localeRepo.save(locale);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.locale.delete',
      entityType: 'locale',
      entityId: id,
    });

    this.eventEmitter.emit('i18n.locale.deleted', { localeId: id, userId });
  }

  // ==================== PROJECT MANAGEMENT ====================

  async createProject(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      sourceLocales?: string[];
      targetLocales?: string[];
      settings?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<TranslationProjectEntity> {
    const existing = await this.projectRepo.findOne({
      where: { organizationId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Project with name ${data.name} already exists`);
    }

    const project = this.projectRepo.create({
      organizationId,
      ...data,
    });

    const saved = await this.projectRepo.save(project);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.project.create',
      entityType: 'translation_project',
      entityId: saved.id,
      metadata: { name: saved.name },
    });

    this.eventEmitter.emit('i18n.project.created', { project: saved, userId });

    return saved;
  }

  async getProjects(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: TranslationProjectEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.projectRepo
      .createQueryBuilder('project')
      .where('project.organizationId = :organizationId', { organizationId })
      .andWhere('project.deletedAt IS NULL');

    if (query.q) qb.andWhere('(project.name ILIKE :q OR project.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('project.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getProject(organizationId: string, id: string): Promise<TranslationProjectEntity> {
    const project = await this.projectRepo.findOne({
      where: { id, organizationId },
      relations: ['namespaces'],
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  // ==================== NAMESPACE MANAGEMENT ====================

  async createNamespace(
    organizationId: string,
    userId: string,
    projectId: string,
    data: {
      name: string;
      description?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<TranslationNamespaceEntity> {
    const project = await this.getProject(organizationId, projectId);

    const existing = await this.namespaceRepo.findOne({
      where: { organizationId, projectId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Namespace with name ${data.name} already exists in this project`);
    }

    const namespace = this.namespaceRepo.create({
      organizationId,
      projectId,
      ...data,
    });

    const saved = await this.namespaceRepo.save(namespace);

    // Update project namespace count
    await this.projectRepo
      .createQueryBuilder()
      .update(TranslationProjectEntity)
      .set({ namespaceCount: () => 'namespace_count + 1' })
      .where('id = :projectId', { projectId })
      .execute();

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.namespace.create',
      entityType: 'translation_namespace',
      entityId: saved.id,
      metadata: { projectId, name: saved.name },
    });

    return saved;
  }

  async getNamespaces(
    organizationId: string,
    projectId: string,
    query: any = {},
  ): Promise<{ data: TranslationNamespaceEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.namespaceRepo
      .createQueryBuilder('namespace')
      .where('namespace.organizationId = :organizationId', { organizationId })
      .andWhere('namespace.projectId = :projectId', { projectId })
      .andWhere('namespace.deletedAt IS NULL');

    if (query.q) qb.andWhere('(namespace.name ILIKE :q OR namespace.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('namespace.name', 'ASC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  // ==================== TRANSLATION KEY MANAGEMENT ====================

  async createKey(
    organizationId: string,
    userId: string,
    namespaceId: string,
    data: {
      key: string;
      description?: string;
      context?: string;
      metadata?: Record<string, any>;
      tags?: string[];
      isPlural?: boolean;
      pluralForms?: Record<string, any>;
    },
  ): Promise<TranslationKeyEntity> {
    const namespace = await this.namespaceRepo.findOne({
      where: { id: namespaceId, organizationId },
    });
    if (!namespace) throw new NotFoundException('Namespace not found');

    const existing = await this.keyRepo.findOne({
      where: { organizationId, namespaceId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Key ${data.key} already exists in this namespace`);
    }

    const translationKey = this.keyRepo.create({
      organizationId,
      namespaceId,
      ...data,
    });

    const saved = await this.keyRepo.save(translationKey);

    // Update namespace key count
    await this.namespaceRepo
      .createQueryBuilder()
      .update(TranslationNamespaceEntity)
      .set({ keyCount: () => 'key_count + 1' })
      .where('id = :namespaceId', { namespaceId })
      .execute();

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.key.create',
      entityType: 'translation_key',
      entityId: saved.id,
      metadata: { namespaceId, key: saved.key },
    });

    this.eventEmitter.emit('i18n.key.created', { key: saved, userId });

    return saved;
  }

  async getKeys(
    organizationId: string,
    namespaceId: string,
    query: any = {},
  ): Promise<{ data: TranslationKeyEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.keyRepo
      .createQueryBuilder('key')
      .where('key.organizationId = :organizationId', { organizationId })
      .andWhere('key.namespaceId = :namespaceId', { namespaceId })
      .andWhere('key.deletedAt IS NULL')
      .leftJoinAndSelect('key.translations', 'translations');

    if (query.isPlural !== undefined) qb.andWhere('key.isPlural = :isPlural', { isPlural: query.isPlural });
    if (query.q) qb.andWhere('(key.key ILIKE :q OR key.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('key.key', 'ASC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getKey(organizationId: string, namespaceId: string, keyId: string): Promise<TranslationKeyEntity> {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, namespaceId, organizationId },
      relations: ['translations', 'translations.locale'],
    });
    if (!key) throw new NotFoundException('Translation key not found');
    return key;
  }

  // ==================== TRANSLATION MANAGEMENT ====================

  async createTranslation(
    organizationId: string,
    userId: string,
    keyId: string,
    localeId: string,
    data: {
      value: string;
      status?: TranslationStatus;
      source?: TranslationSource;
      metadata?: Record<string, any>;
      context?: Record<string, any>;
    },
  ): Promise<TranslationEntity> {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, organizationId },
    });
    if (!key) throw new NotFoundException('Translation key not found');

    const locale = await this.localeRepo.findOne({
      where: { id: localeId, organizationId },
    });
    if (!locale) throw new NotFoundException('Locale not found');

    const existing = await this.translationRepo.findOne({
      where: { keyId, localeId },
    });
    if (existing) {
      throw new ConflictException('Translation already exists for this key and locale');
    }

    const translation = this.translationRepo.create({
      organizationId,
      keyId,
      localeId,
      ...data,
      status: data.status || TranslationStatus.PENDING,
      source: data.source || TranslationSource.MANUAL,
      translatedById: userId,
      translatedAt: new Date(),
    });

    const saved = await this.translationRepo.save(translation);

    // Update namespace translation count
    await this.namespaceRepo
      .createQueryBuilder()
      .update(TranslationNamespaceEntity)
      .set({ translationCount: () => 'translation_count + 1' })
      .where('id = :namespaceId', { namespaceId: key.namespaceId })
      .execute();

    // Update key usage
    await this.keyRepo
      .createQueryBuilder()
      .update(TranslationKeyEntity)
      .set({ usageCount: () => 'usage_count + 1', lastUsedAt: () => 'NOW()' })
      .where('id = :keyId', { keyId })
      .execute();

    // Add to translation memory
    const sourceLocaleCode = await this.resolveSourceLocaleCode(
      organizationId,
      key.namespaceId,
      locale.fallbackCode,
    );
    await this.addToTranslationMemory(
      organizationId,
      sourceLocaleCode,
      locale.code,
      key.key,
      data.value,
      data.context || {},
    );

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.translation.create',
      entityType: 'translation',
      entityId: saved.id,
      metadata: { keyId, localeId, locale: locale.code },
    });

    this.eventEmitter.emit('i18n.translation.created', { translation: saved, userId });

    return saved;
  }

  async getTranslations(
    organizationId: string,
    keyId: string,
  ): Promise<TranslationEntity[]> {
    return this.translationRepo.find({
      where: { keyId, organizationId },
      relations: ['locale'],
      order: { createdAt: 'DESC' },
    });
  }

  async updateTranslation(
    organizationId: string,
    translationId: string,
    userId: string,
    data: {
      value?: string;
      status?: TranslationStatus;
      metadata?: Record<string, any>;
      context?: Record<string, any>;
      reviewNotes?: string;
    },
  ): Promise<TranslationEntity> {
    const translation = await this.translationRepo.findOne({
      where: { id: translationId, organizationId },
      relations: ['key', 'locale'],
    });
    if (!translation) throw new NotFoundException('Translation not found');

    const oldValue = translation.value;
    const oldStatus = translation.status;

    // Create history entry
    const historyEntry = {
      value: oldValue,
      status: oldStatus,
      updatedBy: userId,
      updatedAt: new Date(),
      changes: Object.keys(data),
    };

    translation.history = [...(translation.history || []), historyEntry];
    translation.version += 1;

    Object.assign(translation, data);

    if (data.status === TranslationStatus.APPROVED && oldStatus !== TranslationStatus.APPROVED) {
      translation.reviewedById = userId;
      translation.reviewedAt = new Date();
    }

    if (data.value && data.value !== oldValue) {
      translation.translatedById = userId;
      translation.translatedAt = new Date();
      // Update translation memory
      const sourceLocaleCode = await this.resolveSourceLocaleCode(
        organizationId,
        translation.key.namespaceId,
        translation.locale.fallbackCode,
      );
      await this.addToTranslationMemory(
        organizationId,
        sourceLocaleCode,
        translation.locale.code,
        translation.key.key,
        data.value,
        data.context || {},
      );
    }

    const saved = await this.translationRepo.save(translation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.translation.update',
      entityType: 'translation',
      entityId: saved.id,
      metadata: { changes: Object.keys(data), oldValue, newValue: data.value },
    });

    this.eventEmitter.emit('i18n.translation.updated', { translation: saved, userId });

    return saved;
  }

  async bulkUpdateTranslations(
    organizationId: string,
    userId: string,
    translations: Array<{
      id: string;
      value?: string;
      status?: TranslationStatus;
      metadata?: Record<string, any>;
    }>,
  ): Promise<TranslationEntity[]> {
    const results: TranslationEntity[] = [];

    for (const t of translations) {
      const translation = await this.translationRepo.findOne({
        where: { id: t.id, organizationId },
        relations: ['key', 'locale'],
      });
      if (!translation) continue;

      const oldValue = translation.value;
      translation.value = t.value || translation.value;
      translation.status = t.status || translation.status;
      translation.metadata = { ...translation.metadata, ...t.metadata };
      translation.version += 1;
      translation.history = [
        ...(translation.history || []),
        { value: oldValue, updatedBy: userId, updatedAt: new Date() },
      ];

      if (t.value && t.value !== oldValue) {
        translation.translatedById = userId;
        translation.translatedAt = new Date();
      }

      const saved = await this.translationRepo.save(translation);
      results.push(saved);
    }

    return results;
  }

  // ==================== TRANSLATION MEMORY ====================

  private async resolveSourceLocaleCode(
    organizationId: string,
    namespaceId: string,
    fallbackCode?: string,
  ): Promise<string> {
    const namespace = await this.namespaceRepo.findOne({
      where: { id: namespaceId, organizationId },
      relations: ['project'],
    });
    if (namespace?.project?.sourceLocales?.length) {
      return namespace.project.sourceLocales[0];
    }
    const defaultLocale = await this.localeRepo.findOne({
      where: { organizationId, isDefault: true },
    });
    return defaultLocale?.code || fallbackCode || 'en';
  }

  private async addToTranslationMemory(
    organizationId: string,
    sourceLocale: string,
    targetLocale: string,
    sourceText: string,
    targetText: string,
    context: Record<string, any> = {},
  ): Promise<void> {
    const sourceHash = crypto.createHash('sha256').update(sourceText).digest('hex');
    const targetHash = crypto.createHash('sha256').update(targetText).digest('hex');

    const existing = await this.memoryRepo.findOne({
      where: {
        organizationId,
        sourceLocale,
        targetLocale,
        sourceHash,
      },
    });

    if (existing) {
      existing.usageCount += 1;
      existing.lastUsedAt = new Date();
      existing.quality = Math.min(existing.quality + 0.1, 1);
      await this.memoryRepo.save(existing);
    } else {
      const memory = this.memoryRepo.create({
        organizationId,
        sourceLocale,
        targetLocale,
        sourceText,
        sourceHash,
        targetText,
        targetHash,
        context,
        quality: 0.8,
      });
      await this.memoryRepo.save(memory);
    }
  }

  async getTranslationMemory(
    organizationId: string,
    sourceLocale: string,
    targetLocale: string,
    sourceText: string,
  ): Promise<TranslationMemoryEntity | null> {
    const sourceHash = crypto.createHash('sha256').update(sourceText).digest('hex');

    return this.memoryRepo.findOne({
      where: {
        organizationId,
        sourceLocale,
        targetLocale,
        sourceHash,
      },
      order: { quality: 'DESC', usageCount: 'DESC' },
    });
  }

  async getTranslationMemorySuggestions(
    organizationId: string,
    sourceLocale: string,
    targetLocale: string,
    sourceText: string,
    limit: number = 5,
  ): Promise<TranslationMemoryEntity[]> {
    // Simple fuzzy matching - in production would use more sophisticated algorithms
    const all = await this.memoryRepo.find({
      where: {
        organizationId,
        sourceLocale,
        targetLocale,
      },
      order: { quality: 'DESC', usageCount: 'DESC' },
      take: 100,
    });

    // Calculate similarity (simplified)
    return all
      .map(m => ({
        ...m,
        similarity: this.calculateSimilarity(sourceText, m.sourceText),
      }))
      .filter(m => m.similarity > 0.5)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  }

  private calculateSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;
    if (longer.length === 0) return 1;
    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));
    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
    for (let j = 1; j <= b.length; j++) {
      for (let i = 1; i <= a.length; i++) {
        const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + indicator,
        );
      }
    }
    return matrix[b.length][a.length];
  }

  // ==================== GLOSSARY MANAGEMENT ====================

  async createGlossary(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      locales?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<GlossaryEntity> {
    const existing = await this.glossaryRepo.findOne({
      where: { organizationId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Glossary with name ${data.name} already exists`);
    }

    const glossary = this.glossaryRepo.create({
      organizationId,
      ...data,
    });

    const saved = await this.glossaryRepo.save(glossary);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'i18n.glossary.create',
      entityType: 'glossary',
      entityId: saved.id,
      metadata: { name: saved.name },
    });

    return saved;
  }

  async getGlossaries(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: GlossaryEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.glossaryRepo
      .createQueryBuilder('glossary')
      .where('glossary.organizationId = :organizationId', { organizationId })
      .andWhere('glossary.deletedAt IS NULL');

    if (query.q) qb.andWhere('(glossary.name ILIKE :q OR glossary.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('glossary.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async addGlossaryTerm(
    organizationId: string,
    userId: string,
    glossaryId: string,
    data: {
      sourceTerm: string;
      sourceLocale: string;
      translations: Record<string, string>;
      definition?: string;
      context?: string;
      metadata?: Record<string, any>;
      caseSensitive?: boolean;
      exactMatch?: boolean;
    },
  ): Promise<GlossaryTermEntity> {
    const glossary = await this.glossaryRepo.findOne({
      where: { id: glossaryId, organizationId },
    });
    if (!glossary) throw new NotFoundException('Glossary not found');

    const existing = await this.glossaryTermRepo.findOne({
      where: { glossaryId, sourceTerm: data.sourceTerm, sourceLocale: data.sourceLocale },
    });
    if (existing) {
      throw new ConflictException('Term already exists in this glossary');
    }

    const term = this.glossaryTermRepo.create({
      glossaryId,
      organizationId,
      ...data,
    });

    const saved = await this.glossaryTermRepo.save(term);

    // Update glossary term count
    await this.glossaryRepo
      .createQueryBuilder()
      .update(GlossaryEntity)
      .set({ termCount: () => 'term_count + 1' })
      .where('id = :glossaryId', { glossaryId })
      .execute();

    return saved;
  }

  async getGlossaryTerms(
    organizationId: string,
    glossaryId: string,
    query: any = {},
  ): Promise<{ data: GlossaryTermEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.glossaryTermRepo
      .createQueryBuilder('term')
      .where('term.glossaryId = :glossaryId', { glossaryId })
      .andWhere('term.organizationId = :organizationId', { organizationId })
      .andWhere('term.deletedAt IS NULL');

    if (query.sourceLocale) qb.andWhere('term.sourceLocale = :sourceLocale', { sourceLocale: query.sourceLocale });
    if (query.q) qb.andWhere('(term.sourceTerm ILIKE :q OR term.definition ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('term.sourceTerm', 'ASC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  // ==================== EXPORT/IMPORT ====================

  async exportTranslations(
    organizationId: string,
    projectId: string,
    localeCode: string,
    format: 'json' | 'csv' | 'po' | 'xliff' = 'json',
  ): Promise<any> {
    const project = await this.getProject(organizationId, projectId);
    const locale = await this.localeRepo.findOne({
      where: { organizationId, code: localeCode },
    });
    if (!locale) throw new NotFoundException('Locale not found');

    const namespaces = await this.namespaceRepo.find({
      where: { projectId },
    });

    const result: Record<string, any> = {};

    for (const ns of namespaces) {
      const keys = await this.keyRepo.find({
        where: { namespaceId: ns.id },
        relations: ['translations'],
      });

      for (const key of keys) {
        const translation = key.translations.find(t => t.localeId === locale.id);
        if (translation) {
          if (!result[ns.name]) result[ns.name] = {};
          this.setNestedValue(result[ns.name], key.key, translation.value);
        }
      }
    }

    return result;
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    const parts = path.split('.');
    let current = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!current[parts[i]]) current[parts[i]] = {};
      current = current[parts[i]];
    }
    current[parts[parts.length - 1]] = value;
  }

  async importTranslations(
    organizationId: string,
    userId: string,
    projectId: string,
    localeCode: string,
    data: Record<string, any>,
    options: {
      namespace?: string;
      overwrite?: boolean;
      status?: TranslationStatus;
    } = {},
  ): Promise<{ created: number; updated: number; errors: string[] }> {
    const project = await this.getProject(organizationId, projectId);
    const locale = await this.localeRepo.findOne({
      where: { organizationId, code: localeCode },
    });
    if (!locale) throw new NotFoundException('Locale not found');

    let created = 0;
    let updated = 0;
    const errors: string[] = [];

    const namespaces = options.namespace
      ? await this.namespaceRepo.find({ where: { projectId, name: options.namespace } })
      : await this.namespaceRepo.find({ where: { projectId } });

    for (const ns of namespaces) {
      const nsData = data[ns.name] || {};
      const flatData = this.flattenObject(nsData);

      for (const [keyPath, value] of Object.entries(flatData)) {
        try {
          let key = await this.keyRepo.findOne({
            where: { organizationId, namespaceId: ns.id, key: keyPath },
          });

          if (!key) {
            key = this.keyRepo.create({
              organizationId,
              namespaceId: ns.id,
              key: keyPath,
            });
            await this.keyRepo.save(key);
            created++;
          }

          let translation = await this.translationRepo.findOne({
            where: { keyId: key.id, localeId: locale.id },
          });

          if (translation) {
            if (options.overwrite) {
              translation.value = String(value);
              translation.status = options.status || TranslationStatus.PENDING;
              translation.translatedById = userId;
              translation.translatedAt = new Date();
              translation.version += 1;
              await this.translationRepo.save(translation);
              updated++;
            }
          } else {
            translation = this.translationRepo.create({
              organizationId,
              keyId: key.id,
              localeId: locale.id,
              value: String(value),
              status: options.status || TranslationStatus.PENDING,
              source: TranslationSource.IMPORT,
              translatedById: userId,
              translatedAt: new Date(),
            });
            await this.translationRepo.save(translation);
            created++;
          }
        } catch (error) {
          errors.push(`Failed to import ${keyPath}: ${error.message}`);
        }
      }
    }

    return { created, updated, errors };
  }

  private flattenObject(obj: any, prefix: string = ''): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      const newKey = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        Object.assign(result, this.flattenObject(value, newKey));
      } else {
        result[newKey] = value;
      }
    }
    return result;
  }

  // ==================== TRANSLATION DELIVERY ====================

  async getTranslationsForLocale(
    organizationId: string,
    projectId: string,
    localeCode: string,
    namespace?: string,
  ): Promise<Record<string, any>> {
    const project = await this.getProject(organizationId, projectId);
    const locale = await this.localeRepo.findOne({
      where: { organizationId, code: localeCode },
    });
    if (!locale) throw new NotFoundException('Locale not found');

    const namespaces = namespace
      ? await this.namespaceRepo.find({ where: { projectId, name: namespace } })
      : await this.namespaceRepo.find({ where: { projectId } });

    const result: Record<string, any> = {};

    for (const ns of namespaces) {
      const keys = await this.keyRepo.find({
        where: { namespaceId: ns.id },
        relations: ['translations'],
      });

      const nsResult: Record<string, any> = {};
      for (const key of keys) {
        const translation = key.translations.find(t => t.localeId === locale.id && t.status === TranslationStatus.PUBLISHED);
        if (translation) {
          this.setNestedValue(nsResult, key.key, translation.value);
        } else if (locale.fallbackCode) {
          // Try fallback locale
          const fallbackLocale = await this.localeRepo.findOne({
            where: { organizationId, code: locale.fallbackCode },
          });
          if (fallbackLocale) {
            const fallbackTranslation = key.translations.find(t => t.localeId === fallbackLocale.id && t.status === TranslationStatus.PUBLISHED);
            if (fallbackTranslation) {
              this.setNestedValue(nsResult, key.key, fallbackTranslation.value);
            }
          }
        }
      }

      if (Object.keys(nsResult).length > 0) {
        result[ns.name] = nsResult;
      }
    }

    return result;
  }

  // ==================== STATISTICS ====================

  async getProjectStats(organizationId: string, projectId: string): Promise<any> {
    const project = await this.getProject(organizationId, projectId);
    const locales = await this.localeRepo.find({ where: { organizationId, status: LocaleStatus.ACTIVE } });

    const namespaces = await this.namespaceRepo.find({ where: { projectId } });

    let totalKeys = 0;
    let totalTranslations = 0;
    const localeStats: Record<string, { translated: number; total: number; percentage: number }> = {};

    for (const locale of locales) {
      localeStats[locale.code] = { translated: 0, total: 0, percentage: 0 };
    }

    for (const ns of namespaces) {
      const keys = await this.keyRepo.find({ where: { namespaceId: ns.id } });
      totalKeys += keys.length;

      for (const locale of locales) {
        const translations = await this.translationRepo
          .createQueryBuilder('t')
          .innerJoin('t.key', 'k')
          .where('k.namespaceId = :namespaceId', { namespaceId: ns.id })
          .andWhere('t.localeId = :localeId', { localeId: locale.id })
          .andWhere('t.status = :status', { status: TranslationStatus.PUBLISHED })
          .getCount();

        localeStats[locale.code].translated += translations;
        localeStats[locale.code].total += keys.length;
        totalTranslations += translations;
      }
    }

    for (const locale of locales) {
      const stat = localeStats[locale.code];
      stat.percentage = stat.total > 0 ? (stat.translated / stat.total) * 100 : 0;
    }

    return {
      project: {
        id: project.id,
        name: project.name,
        namespaceCount: namespaces.length,
        keyCount: totalKeys,
        translationCount: totalTranslations,
      },
      locales: localeStats,
      completionRate: totalKeys > 0 ? (totalTranslations / (totalKeys * locales.length)) * 100 : 0,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async updateProjectStatistics(): Promise<void> {
    this.logger.log('Updating project statistics...');

    const projects = await this.projectRepo.find({
      where: { deletedAt: null },
    });

    for (const project of projects) {
      try {
        const namespaces = await this.namespaceRepo.find({ where: { projectId: project.id } });
        let totalKeys = 0;
        let totalTranslations = 0;

        for (const ns of namespaces) {
          const keyCount = await this.keyRepo.count({ where: { namespaceId: ns.id } });
          const translationCount = await this.translationRepo
            .createQueryBuilder('t')
            .innerJoin('t.key', 'k')
            .where('k.namespaceId = :namespaceId', { namespaceId: ns.id })
            .getCount();

          totalKeys += keyCount;
          totalTranslations += translationCount;
        }

        await this.projectRepo
          .createQueryBuilder()
          .update(TranslationProjectEntity)
          .set({
            namespaceCount: namespaces.length,
            keyCount: totalKeys,
            translationCount: totalTranslations,
          })
          .where('id = :projectId', { projectId: project.id })
          .execute();

        for (const ns of namespaces) {
          const keyCount = await this.keyRepo.count({ where: { namespaceId: ns.id } });
          const translationCount = await this.translationRepo
            .createQueryBuilder('t')
            .innerJoin('t.key', 'k')
            .where('k.namespaceId = :namespaceId', { namespaceId: ns.id })
            .getCount();

          await this.namespaceRepo
            .createQueryBuilder()
            .update(TranslationNamespaceEntity)
            .set({ keyCount, translationCount })
            .where('id = :namespaceId', { namespaceId: ns.id })
            .execute();
        }
      } catch (error) {
        this.logger.error(`Failed to update stats for project ${project.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupTranslationMemory(): Promise<void> {
    const retentionDays = parseInt(process.env.I18N_MEMORY_RETENTION_DAYS || '365', 10);
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.memoryRepo
      .createQueryBuilder()
      .delete()
      .from(TranslationMemoryEntity)
      .where('lastUsedAt < :cutoff', { cutoff: cutoffDate })
      .andWhere('usageCount < :minUsage', { minUsage: 2 })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} translation memory entries`);
  }

  @Cron(CronExpression.EVERY_WEEK)
  async optimizeTranslationMemory(): Promise<void> {
    // Merge similar entries, update quality scores
    this.logger.log('Optimizing translation memory...');
  }
}