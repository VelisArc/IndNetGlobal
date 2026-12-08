import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  TranslationProjectEntity,
  TranslationNamespaceEntity,
  TranslationKeyEntity,
  TranslationEntity,
  TranslationMemoryEntity,
  TranslationStatus,
  LocaleEntity,
  LocaleStatus,
} from './entities/i18n.entity';

@Injectable()
export class I18nLocalizationScheduler {
  private readonly logger = new Logger(I18nLocalizationScheduler.name);

  constructor(
    @InjectRepository(TranslationProjectEntity)
    private readonly projectRepo: Repository<TranslationProjectEntity>,
    @InjectRepository(TranslationNamespaceEntity)
    private readonly namespaceRepo: Repository<TranslationNamespaceEntity>,
    @InjectRepository(TranslationKeyEntity)
    private readonly keyRepo: Repository<TranslationKeyEntity>,
    @InjectRepository(TranslationEntity)
    private readonly translationRepo: Repository<TranslationEntity>,
    @InjectRepository(TranslationMemoryEntity)
    private readonly memoryRepo: Repository<TranslationMemoryEntity>,
    @InjectRepository(LocaleEntity)
    private readonly localeRepo: Repository<LocaleEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== STATISTICS UPDATE ====================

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

  // ==================== TRANSLATION MEMORY CLEANUP ====================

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

  // ==================== TRANSLATION MEMORY OPTIMIZATION ====================

  @Cron(CronExpression.EVERY_WEEK)
  async optimizeTranslationMemory(): Promise<void> {
    this.logger.log('Optimizing translation memory...');

    // Find and merge similar entries
    // This would use more sophisticated algorithms in production
    // For now, just log the optimization run

    const totalEntries = await this.memoryRepo.count();
    this.logger.log(`Translation memory has ${totalEntries} entries`);

    // Find duplicate source-target pairs
    const duplicates = await this.memoryRepo
      .createQueryBuilder('m')
      .select('m.sourceLocale, m.targetLocale, m.sourceHash, m.targetHash, COUNT(*) as count')
      .groupBy('m.sourceLocale, m.targetLocale, m.sourceHash, m.targetHash')
      .having('COUNT(*) > 1')
      .getRawMany();

    if (duplicates.length > 0) {
      this.logger.warn(`Found ${duplicates.length} duplicate translation memory entries`);
      this.eventEmitter.emit('i18n.memory.duplicates_found', { count: duplicates.length });
    }
  }

  // ==================== LOCALE HEALTH CHECK ====================

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async checkLocaleHealth(): Promise<void> {
    const locales = await this.localeRepo.find({
      where: { status: LocaleStatus.ACTIVE },
    });

    for (const locale of locales) {
      // Check if locale has any translations
      const translationCount = await this.translationRepo.count({
        where: { localeId: locale.id },
      });

      if (translationCount === 0) {
        this.logger.warn(`Locale ${locale.code} (${locale.id}) has no translations`);
        this.eventEmitter.emit('i18n.locale.no_translations', { locale });
      }

      // Check if default locale is set
      if (locale.isDefault) {
        const activeLocales = await this.localeRepo.count({
          where: { organizationId: locale.organizationId, status: LocaleStatus.ACTIVE },
        });

        if (activeLocales === 1) {
          this.logger.warn(`Organization ${locale.organizationId} only has one active locale (the default)`);
        }
      }
    }
  }

  // ==================== TRANSLATION COMPLETION CHECK ====================

  @Cron(CronExpression.EVERY_6_HOURS)
  async checkTranslationCompletion(): Promise<void> {
    const projects = await this.projectRepo.find({
      where: { deletedAt: null },
    });

    for (const project of projects) {
      const targetLocales = project.targetLocales || [];
      const sourceLocales = project.sourceLocales || [];

      if (targetLocales.length === 0) continue;

      for (const targetLocaleCode of targetLocales) {
        const targetLocale = await this.localeRepo.findOne({
          where: { organizationId: project.organizationId, code: targetLocaleCode },
        });

        if (!targetLocale) continue;

        const namespaces = await this.namespaceRepo.find({ where: { projectId: project.id } });
        let totalKeys = 0;
        let translatedKeys = 0;

        for (const ns of namespaces) {
          const keys = await this.keyRepo.find({ where: { namespaceId: ns.id } });
          totalKeys += keys.length;

          for (const key of keys) {
            const translation = await this.translationRepo.findOne({
              where: {
                keyId: key.id,
                localeId: targetLocale.id,
                status: TranslationStatus.PUBLISHED,
              },
            });
            if (translation) translatedKeys++;
          }
        }

        const completionRate = totalKeys > 0 ? (translatedKeys / totalKeys) * 100 : 0;

        // Alert if completion rate drops below threshold
        const threshold = project.settings?.completionAlertThreshold || 50;
        if (completionRate < threshold) {
          this.logger.warn(
            `Project ${project.name} (${project.id}) locale ${targetLocaleCode} completion rate: ${completionRate.toFixed(1)}% (threshold: ${threshold}%)`,
          );
          this.eventEmitter.emit('i18n.project.low_completion', {
            project,
            locale: targetLocale,
            completionRate,
            threshold,
          });
        }
      }
    }
  }

  // ==================== STALE TRANSLATION DETECTION ====================

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async detectStaleTranslations(): Promise<void> {
    const staleDays = parseInt(process.env.I18N_STALE_DAYS || '90', 10);
    const cutoffDate = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);

    const staleTranslations = await this.translationRepo
      .createQueryBuilder('t')
      .where('t.status IN (:...statuses)', { statuses: [TranslationStatus.PUBLISHED, TranslationStatus.APPROVED] })
      .andWhere('t.updatedAt < :cutoff', { cutoff: cutoffDate })
      .andWhere('t.deletedAt IS NULL')
      .getCount();

    if (staleTranslations > 0) {
      this.logger.log(`Found ${staleTranslations} potentially stale translations (not updated in ${staleDays} days)`);
      this.eventEmitter.emit('i18n.translations.stale_detected', { count: staleTranslations, staleDays });
    }
  }

  // ==================== MISSING TRANSLATION ALERTS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async alertMissingTranslations(): Promise<void> {
    const projects = await this.projectRepo.find({
      where: { deletedAt: null },
    });

    for (const project of projects) {
      const targetLocales = project.targetLocales || [];
      const sourceLocales = project.sourceLocales || [];

      if (targetLocales.length === 0 || sourceLocales.length === 0) continue;

      const sourceLocaleCode = sourceLocales[0];
      const sourceLocale = await this.localeRepo.findOne({
        where: { organizationId: project.organizationId, code: sourceLocaleCode },
      });

      if (!sourceLocale) continue;

      const namespaces = await this.namespaceRepo.find({ where: { projectId: project.id } });

      for (const targetLocaleCode of targetLocales) {
        const targetLocale = await this.localeRepo.findOne({
          where: { organizationId: project.organizationId, code: targetLocaleCode },
        });

        if (!targetLocale) continue;

        let missingCount = 0;

        for (const ns of namespaces) {
          const sourceKeys = await this.keyRepo
            .createQueryBuilder('k')
            .innerJoin('k.translations', 't')
            .where('k.namespaceId = :namespaceId', { namespaceId: ns.id })
            .andWhere('t.localeId = :localeId', { localeId: sourceLocale.id })
            .andWhere('t.status = :status', { status: TranslationStatus.PUBLISHED })
            .getCount();

          const targetTranslations = await this.translationRepo
            .createQueryBuilder('t')
            .innerJoin('t.key', 'k')
            .where('k.namespaceId = :namespaceId', { namespaceId: ns.id })
            .andWhere('t.localeId = :localeId', { localeId: targetLocale.id })
            .andWhere('t.status = :status', { status: TranslationStatus.PUBLISHED })
            .getCount();

          missingCount += sourceKeys - targetTranslations;
        }

        if (missingCount > 0) {
          this.logger.log(
            `Project ${project.name} missing ${missingCount} translations for locale ${targetLocaleCode}`,
          );
          this.eventEmitter.emit('i18n.project.missing_translations', {
            project,
            sourceLocale,
            targetLocale,
            missingCount,
          });
        }
      }
    }
  }
}