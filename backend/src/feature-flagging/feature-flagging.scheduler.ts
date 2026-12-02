import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  FeatureFlagEntity,
  FeatureFlagStatus,
  FeatureFlagVariantEntity,
  FeatureFlagEvaluationEntity,
} from './entities/feature-flagging.entity';

@Injectable()
export class FeatureFlaggingScheduler {
  private readonly logger = new Logger(FeatureFlaggingScheduler.name);

  constructor(
    @InjectRepository(FeatureFlagEntity)
    private readonly flagRepo: Repository<FeatureFlagEntity>,
    @InjectRepository(FeatureFlagVariantEntity)
    private readonly variantRepo: Repository<FeatureFlagVariantEntity>,
    @InjectRepository(FeatureFlagEvaluationEntity)
    private readonly evaluationRepo: Repository<FeatureFlagEvaluationEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== METRICS UPDATE ====================

  @Cron('0 */15 * * * *')
  async updateFlagMetrics(): Promise<void> {
    this.logger.debug('Updating feature flag metrics...');

    const flags = await this.flagRepo.find({
      where: { status: FeatureFlagStatus.ACTIVE },
    });

    for (const flag of flags) {
      try {
        const evaluations = await this.evaluationRepo
          .createQueryBuilder('evaluation')
          .where('evaluation.flagId = :flagId', { flagId: flag.id })
          .select('COUNT(*)', 'count')
          .addSelect('COUNT(DISTINCT evaluation.user_id)', 'uniqueUsers')
          .getRawOne();

        await this.flagRepo
          .createQueryBuilder()
          .update(FeatureFlagEntity)
          .set({
            evaluationCount: parseInt(evaluations?.count || '0'),
            uniqueUserCount: parseInt(evaluations?.uniqueUsers || '0'),
            lastEvaluatedAt: () => 'NOW()',
          })
          .where('id = :flagId', { flagId: flag.id })
          .execute();

        // Update variant metrics
        const variants = await this.variantRepo.find({ where: { flagId: flag.id } });
        for (const variant of variants) {
          const variantEvals = await this.evaluationRepo
            .createQueryBuilder('evaluation')
            .where('evaluation.variantId = :variantId', { variantId: variant.id })
            .select('COUNT(*)', 'count')
            .addSelect('COUNT(DISTINCT evaluation.user_id)', 'uniqueUsers')
            .getRawOne();

          await this.variantRepo
            .createQueryBuilder()
            .update(FeatureFlagVariantEntity)
            .set({
              evaluationCount: parseInt(variantEvals?.count || '0'),
              uniqueUserCount: parseInt(variantEvals?.uniqueUsers || '0'),
            })
            .where('id = :variantId', { variantId: variant.id })
            .execute();
        }
      } catch (error) {
        this.logger.error(`Failed to update metrics for flag ${flag.id}: ${error.message}`);
      }
    }
  }

  // ==================== DAILY ANALYTICS AGGREGATION ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily feature flag analytics...');
    // Implementation would aggregate evaluations into daily stats
  }

  // ==================== CLEANUP ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldEvaluations(): Promise<void> {
    const retentionDays = parseInt(process.env.FEATURE_FLAG_EVALUATION_RETENTION_DAYS || '90', 10);
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.evaluationRepo
      .createQueryBuilder()
      .delete()
      .from(FeatureFlagEvaluationEntity)
      .where('timestamp < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} feature flag evaluations older than ${retentionDays} days`);
  }

  // ==================== HEALTH CHECKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async checkFlagHealth(): Promise<void> {
    const flags = await this.flagRepo.find({
      where: { status: FeatureFlagStatus.ACTIVE },
    });

    for (const flag of flags) {
      const recentEvaluations = await this.evaluationRepo.count({
        where: {
          flagId: flag.id,
          timestamp: MoreThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        },
      });

      if (recentEvaluations === 0) {
        this.logger.warn(`Feature flag ${flag.key} (${flag.id}) has no evaluations in last 24 hours`);
        this.eventEmitter.emit('feature_flag.no_evaluations', { flag });
      }

      // Check for stale flags (not updated in 90 days)
      const staleDays = 90;
      const staleCutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
      if (flag.updatedAt < staleCutoff) {
        this.logger.warn(`Feature flag ${flag.key} has not been updated in ${staleDays} days`);
        this.eventEmitter.emit('feature_flag.stale', { flag, staleDays });
      }

      // Check variant weight distribution
      const variants = await this.variantRepo.find({ where: { flagId: flag.id } });
      if (variants.length > 1) {
        const totalWeight = variants.reduce((sum, v) => sum + Number(v.weight), 0);
        if (Math.abs(totalWeight - 100) > 0.01) {
          this.logger.warn(`Feature flag ${flag.key} variant weights sum to ${totalWeight}% (should be 100%)`);
          this.eventEmitter.emit('feature_flag.weight_mismatch', { flag, totalWeight });
        }
      }
    }
  }

  // ==================== ROLLOUT MONITORING ====================

  @Cron(CronExpression.EVERY_HOUR)
  async monitorRollouts(): Promise<void> {
    const flags = await this.flagRepo.find({
      where: { status: FeatureFlagStatus.ACTIVE },
      relations: ['variants'],
    });

    for (const flag of flags) {
      // Check for gradual rollout flags
      const rolloutConfig = flag.targeting?.rollout;
      if (rolloutConfig && rolloutConfig.enabled) {
        const targetPercentage = rolloutConfig.percentage || 0;
        const currentPercentage = (flag.evaluationCount > 0
          ? (flag.variants.find(v => v.key !== 'control')?.evaluationCount || 0) / flag.evaluationCount * 100
          : 0);

        // Alert if rollout is behind schedule
        if (currentPercentage < targetPercentage * 0.8) {
          this.logger.warn(
            `Feature flag ${flag.key} rollout behind: ${currentPercentage.toFixed(1)}% vs target ${targetPercentage}%`,
          );
          this.eventEmitter.emit('feature_flag.rollout_behind', { flag, currentPercentage, targetPercentage });
        }
      }
    }
  }
}