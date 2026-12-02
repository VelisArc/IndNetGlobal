import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ExperimentEntity,
  ExperimentStatus,
  ExperimentVariantEntity,
  ExperimentAssignmentEntity,
  ExperimentAnalyticsEntity,
} from './entities/experimentation.entity';

@Injectable()
export class ExperimentationPlatformScheduler {
  private readonly logger = new Logger(ExperimentationPlatformScheduler.name);

  constructor(
    @InjectRepository(ExperimentEntity)
    private readonly experimentRepo: Repository<ExperimentEntity>,
    @InjectRepository(ExperimentVariantEntity)
    private readonly variantRepo: Repository<ExperimentVariantEntity>,
    @InjectRepository(ExperimentAssignmentEntity)
    private readonly assignmentRepo: Repository<ExperimentAssignmentEntity>,
    @InjectRepository(ExperimentAnalyticsEntity)
    private readonly analyticsRepo: Repository<ExperimentAnalyticsEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== METRICS CALCULATION ====================

  @Cron('0 */15 * * * *')
  async updateRunningExperimentMetrics(): Promise<void> {
    this.logger.debug('Updating running experiment metrics...');

    const experiments = await this.experimentRepo.find({
      where: { status: ExperimentStatus.RUNNING },
      relations: ['variants'],
    });

    for (const experiment of experiments) {
      try {
        await this.updateExperimentMetrics(experiment);
      } catch (error) {
        this.logger.error(`Failed to update metrics for experiment ${experiment.id}: ${error.message}`);
      }
    }
  }

  private async updateExperimentMetrics(experiment: ExperimentEntity): Promise<void> {
    const variants = experiment.variants;

    for (const variant of variants) {
      // Get current counts
      const [participantCount, conversionCount, totalRevenue] = await Promise.all([
        this.assignmentRepo.count({ where: { experimentId: experiment.id, variantId: variant.id } }),
        this.assignmentRepo.count({
          where: { experimentId: experiment.id, variantId: variant.id },
        }),
        this.assignmentRepo
          .createQueryBuilder('assignment')
          .select('SUM(assignment.revenue)', 'total')
          .where('assignment.experimentId = :experimentId', { experimentId: experiment.id })
          .andWhere('assignment.variantId = :variantId', { variantId: variant.id })
          .getRawOne(),
      ]);

      const revenue = parseFloat(totalRevenue?.total || '0');
      const conversionRate = participantCount > 0 ? (conversionCount / participantCount) * 100 : 0;
      const avgRevenuePerUser = participantCount > 0 ? revenue / participantCount : 0;

      // Update variant
      await this.variantRepo
        .createQueryBuilder()
        .update(ExperimentVariantEntity)
        .set({
          participantCount,
          conversionCount,
          conversionRate,
          totalRevenue: revenue,
          avgRevenuePerUser,
        })
        .where('id = :variantId', { variantId: variant.id })
        .execute();
    }

    // Update experiment totals
    const experimentStats = await this.assignmentRepo
      .createQueryBuilder('assignment')
      .select('COUNT(*)', 'participants')
      .addSelect('SUM(CASE WHEN assignment.converted_at IS NOT NULL THEN 1 ELSE 0 END)', 'conversions')
      .addSelect('SUM(assignment.revenue)', 'revenue')
      .where('assignment.experimentId = :experimentId', { experimentId: experiment.id })
      .getRawOne();

    const participants = parseInt(experimentStats?.participants || '0');
    const conversions = parseInt(experimentStats?.conversions || '0');
    const revenue = parseFloat(experimentStats?.revenue || '0');
    const conversionRate = participants > 0 ? (conversions / participants) * 100 : 0;

    await this.experimentRepo
      .createQueryBuilder()
      .update(ExperimentEntity)
      .set({
        participantCount: participants,
        conversionCount: conversions,
        conversionRate,
      })
      .where('id = :experimentId', { experimentId: experiment.id })
      .execute();
  }

  // ==================== DAILY ANALYTICS AGGREGATION ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily experiment analytics...');

    const yesterday = new Date();
    yesterday.setHours(0, 0, 0, 0);
    yesterday.setDate(yesterday.getDate() - 1);

    const experiments = await this.experimentRepo.find({
      where: { status: In([ExperimentStatus.RUNNING, ExperimentStatus.COMPLETED]) },
    });

    for (const experiment of experiments) {
      try {
        await this.aggregateExperimentDailyAnalytics(experiment.id, experiment.organizationId, yesterday);
      } catch (error) {
        this.logger.error(`Failed to aggregate analytics for experiment ${experiment.id}: ${error.message}`);
      }
    }
  }

  private async aggregateExperimentDailyAnalytics(
    experimentId: string,
    organizationId: string,
    date: Date,
  ): Promise<void> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const variants = await this.variantRepo.find({ where: { experimentId } });

    // Aggregate per variant
    for (const variant of variants) {
      const assignments = await this.assignmentRepo
        .createQueryBuilder('assignment')
        .where('assignment.experimentId = :experimentId', { experimentId })
        .andWhere('assignment.variantId = :variantId', { variantId: variant.id })
        .andWhere('assignment.assignedAt BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
        .getMany();

      const conversions = assignments.filter(a => a.convertedAt && a.convertedAt >= startOfDay && a.convertedAt <= endOfDay);
      const totalRevenue = assignments.reduce((sum, a) => sum + Number(a.revenue), 0);

      const analytics = this.analyticsRepo.create({
        experimentId,
        variantId: variant.id,
        organizationId,
        date: startOfDay,
        participants: assignments.length,
        conversions: conversions.length,
        conversionRate: assignments.length > 0 ? (conversions.length / assignments.length) * 100 : 0,
        totalRevenue,
        avgRevenuePerUser: assignments.length > 0 ? totalRevenue / assignments.length : 0,
      });

      await this.analyticsRepo.save(analytics);
    }

    // Aggregate overall (no variantId)
    const allAssignments = await this.assignmentRepo
      .createQueryBuilder('assignment')
      .where('assignment.experimentId = :experimentId', { experimentId })
      .andWhere('assignment.assignedAt BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .getMany();

    const allConversions = allAssignments.filter(a => a.convertedAt && a.convertedAt >= startOfDay && a.convertedAt <= endOfDay);
    const allRevenue = allAssignments.reduce((sum, a) => sum + Number(a.revenue), 0);

    const overallAnalytics = this.analyticsRepo.create({
      experimentId,
      organizationId,
      date: startOfDay,
      participants: allAssignments.length,
      conversions: allConversions.length,
      conversionRate: allAssignments.length > 0 ? (allConversions.length / allAssignments.length) * 100 : 0,
      totalRevenue: allRevenue,
      avgRevenuePerUser: allAssignments.length > 0 ? allRevenue / allAssignments.length : 0,
    });

    await this.analyticsRepo.save(overallAnalytics);
  }

  // ==================== SCHEDULING ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkExperimentScheduling(): Promise<void> {
    const now = new Date();

    // Start scheduled experiments
    const toStart = await this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.status = :status', { status: ExperimentStatus.DRAFT })
      .andWhere("experiment.scheduling->>'startAt' IS NOT NULL")
      .andWhere("experiment.scheduling->>'startAt' <= :now", { now: now.toISOString() })
      .getMany();

    for (const experiment of toStart) {
      try {
        experiment.status = ExperimentStatus.RUNNING;
        experiment.startedAt = now;
        await this.experimentRepo.save(experiment);
        this.logger.log(`Auto-started experiment ${experiment.id} (${experiment.key})`);
        this.eventEmitter.emit('experiment.auto_started', { experiment });
      } catch (error) {
        this.logger.error(`Failed to auto-start experiment ${experiment.id}: ${error.message}`);
      }
    }

    // End scheduled experiments
    const toEnd = await this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.status = :status', { status: ExperimentStatus.RUNNING })
      .andWhere("experiment.scheduling->>'endAt' IS NOT NULL")
      .andWhere("experiment.scheduling->>'endAt' <= :now", { now: now.toISOString() })
      .getMany();

    for (const experiment of toEnd) {
      try {
        experiment.status = ExperimentStatus.COMPLETED;
        experiment.endedAt = now;
        await this.experimentRepo.save(experiment);
        this.logger.log(`Auto-completed experiment ${experiment.id} (${experiment.key})`);
        this.eventEmitter.emit('experiment.auto_completed', { experiment });
      } catch (error) {
        this.logger.error(`Failed to auto-complete experiment ${experiment.id}: ${error.message}`);
      }
    }

    // Pause experiments that have reached max duration
    const toPause = await this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.status = :status', { status: ExperimentStatus.RUNNING })
      .andWhere("experiment.scheduling->>'maxDurationHours' IS NOT NULL")
      .andWhere('experiment.startedAt IS NOT NULL')
      .getMany();

    for (const experiment of toPause) {
      const maxDurationHours = experiment.scheduling?.maxDurationHours;
      if (maxDurationHours) {
        const maxEndTime = new Date(experiment.startedAt.getTime() + maxDurationHours * 60 * 60 * 1000);
        if (now >= maxEndTime) {
          try {
            experiment.status = ExperimentStatus.PAUSED;
            await this.experimentRepo.save(experiment);
            this.logger.log(`Auto-paused experiment ${experiment.id} (reached max duration)`);
            this.eventEmitter.emit('experiment.auto_paused', { experiment, reason: 'max_duration_reached' });
          } catch (error) {
            this.logger.error(`Failed to auto-pause experiment ${experiment.id}: ${error.message}`);
          }
        }
      }
    }
  }

  // ==================== STATISTICAL SIGNIFICANCE CHECKING ====================

  @Cron(CronExpression.EVERY_HOUR)
  async checkStatisticalSignificance(): Promise<void> {
    this.logger.debug('Checking statistical significance for running experiments...');

    const experiments = await this.experimentRepo.find({
      where: { status: ExperimentStatus.RUNNING },
      relations: ['variants', 'goals'],
    });

    for (const experiment of experiments) {
      try {
        await this.checkExperimentSignificance(experiment);
      } catch (error) {
        this.logger.error(`Failed to check significance for experiment ${experiment.id}: ${error.message}`);
      }
    }
  }

  private async checkExperimentSignificance(experiment: ExperimentEntity): Promise<void> {
    const primaryGoal = experiment.goals.find(g => g.isPrimary);
    if (!primaryGoal) return;

    const controlVariant = experiment.variants.find(v => v.isControl);
    const treatmentVariants = experiment.variants.filter(v => !v.isControl);

    if (!controlVariant || treatmentVariants.length === 0) return;

    // Check if any treatment variant has reached significance
    for (const treatment of treatmentVariants) {
      const significance = this.calculateSignificance(controlVariant, treatment, primaryGoal);

      if (significance.significant && significance.confidence >= 95) {
        // Check if we should auto-complete based on configuration
        const autoComplete = experiment.scheduling?.autoCompleteOnSignificance;
        const minSampleSize = experiment.scheduling?.minSampleSize || 100;

        if (autoComplete && treatment.participantCount >= minSampleSize && controlVariant.participantCount >= minSampleSize) {
          this.logger.log(`Experiment ${experiment.id} reached statistical significance for variant ${treatment.key}`);
          this.eventEmitter.emit('experiment.significance_reached', {
            experiment,
            treatmentVariant: treatment,
            controlVariant,
            significance,
            goal: primaryGoal,
          });
        }
      }
    }
  }

  private calculateSignificance(
    control: ExperimentVariantEntity,
    treatment: ExperimentVariantEntity,
    goal: any,
  ): any {
    const n1 = control.participantCount;
    const n2 = treatment.participantCount;

    if (n1 < 30 || n2 < 30) {
      return { significant: false, pValue: 1, confidence: 0, message: 'Insufficient sample size (min 30 per variant)' };
    }

    const c1 = control.conversionCount;
    const c2 = treatment.conversionCount;

    const p1 = c1 / n1;
    const p2 = c2 / n2;
    const p = (c1 + c2) / (n1 + n2);

    const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    if (se === 0) {
      return { significant: false, pValue: 1, confidence: 0, message: 'No variance' };
    }

    const z = (p2 - p1) / se;
    const pValue = 2 * (1 - this.normalCDF(Math.abs(z)));

    const confidence = (1 - pValue) * 100;
    const significant = pValue < 0.05;

    return {
      significant,
      pValue,
      confidence,
      lift: p1 > 0 ? ((p2 - p1) / p1) * 100 : 0,
      zScore: z,
      message: significant ? 'Statistically significant' : 'Not statistically significant',
    };
  }

  private normalCDF(x: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - prob : prob;
  }

  // ==================== CLEANUP ====================

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldData(): Promise<void> {
    const eventRetentionDays = parseInt(process.env.EXPERIMENT_EVENT_RETENTION_DAYS || '90', 10);
    const analyticsRetentionDays = parseInt(process.env.EXPERIMENT_ANALYTICS_RETENTION_DAYS || '365', 10);

    const eventCutoff = new Date(Date.now() - eventRetentionDays * 24 * 60 * 60 * 1000);
    const analyticsCutoff = new Date(Date.now() - analyticsRetentionDays * 24 * 60 * 60 * 1000);
    analyticsCutoff.setHours(0, 0, 0, 0);

    // Clean up old events (handled by the service)
    // Clean up old analytics
    const analyticsResult = await this.analyticsRepo
      .createQueryBuilder()
      .delete()
      .from(ExperimentAnalyticsEntity)
      .where('date < :cutoff', { cutoff: analyticsCutoff })
      .execute();

    this.logger.log(`Cleaned up ${analyticsResult.affected || 0} analytics records older than ${analyticsRetentionDays} days`);
  }

  // ==================== HEALTH MONITORING ====================

  @Cron(CronExpression.EVERY_10_MINUTES)
  async monitorExperimentHealth(): Promise<void> {
    const experiments = await this.experimentRepo.find({
      where: { status: ExperimentStatus.RUNNING },
    });

    for (const experiment of experiments) {
      // Check for stuck experiments (no new assignments in 24 hours)
      const recentAssignments = await this.assignmentRepo.count({
        where: {
          experimentId: experiment.id,
          assignedAt: MoreThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        },
      });

      if (recentAssignments === 0) {
        this.logger.warn(`Experiment ${experiment.id} has no new assignments in 24 hours`);
        this.eventEmitter.emit('experiment.no_traffic', { experiment });
      }

      // Check for imbalance in variant allocation
      const variantCounts = await this.assignmentRepo
        .createQueryBuilder('assignment')
        .select('assignment.variantId', 'variantId')
        .addSelect('COUNT(*)', 'count')
        .where('assignment.experimentId = :experimentId', { experimentId: experiment.id })
        .groupBy('assignment.variantId')
        .getRawMany();

      const expectedWeights: Record<string, number> = {};
      for (const variant of experiment.variants) {
        expectedWeights[variant.id] = Number(variant.weight);
      }

      const totalExpected = Object.values(expectedWeights).reduce((a, b) => a + b, 0);
      const totalActual = variantCounts.reduce((sum, v) => sum + parseInt(v.count), 0);

      if (totalActual > 100) { // Only check after sufficient sample
        for (const vc of variantCounts) {
          const expectedPct = expectedWeights[vc.variantId] / totalExpected;
          const actualPct = parseInt(vc.count) / totalActual;
          const deviation = Math.abs(actualPct - expectedPct) / expectedPct;

          if (deviation > 0.2) { // 20% deviation threshold
            this.logger.warn(`Experiment ${experiment.id} variant ${vc.variantId} has ${(deviation * 100).toFixed(1)}% allocation deviation`);
            this.eventEmitter.emit('experiment.allocation_imbalance', {
              experiment,
              variantId: vc.variantId,
              expectedPct,
              actualPct,
              deviation,
            });
          }
        }
      }
    }
  }
}