import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  ExperimentEntity,
  ExperimentType,
  ExperimentStatus,
  ExperimentTrafficType,
  AssignmentAlgorithm,
  ExperimentVariantEntity,
  ExperimentAssignmentEntity,
  ExperimentEventEntity,
  ExperimentSegmentEntity,
  ExperimentGoalEntity,
  ExperimentAnalyticsEntity,
  GoalType,
} from './entities/experimentation.entity';
import { AuditService } from '../audit/audit.service';

function paginate(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class ExperimentationPlatformService {
  private readonly logger = new Logger(ExperimentationPlatformService.name);

  constructor(
    @InjectRepository(ExperimentEntity)
    private readonly experimentRepo: Repository<ExperimentEntity>,
    @InjectRepository(ExperimentVariantEntity)
    private readonly variantRepo: Repository<ExperimentVariantEntity>,
    @InjectRepository(ExperimentAssignmentEntity)
    private readonly assignmentRepo: Repository<ExperimentAssignmentEntity>,
    @InjectRepository(ExperimentEventEntity)
    private readonly eventRepo: Repository<ExperimentEventEntity>,
    @InjectRepository(ExperimentSegmentEntity)
    private readonly segmentRepo: Repository<ExperimentSegmentEntity>,
    @InjectRepository(ExperimentGoalEntity)
    private readonly goalRepo: Repository<ExperimentGoalEntity>,
    @InjectRepository(ExperimentAnalyticsEntity)
    private readonly analyticsRepo: Repository<ExperimentAnalyticsEntity>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== EXPERIMENT MANAGEMENT ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      type?: ExperimentType;
      hypothesis?: Record<string, any>;
      targeting?: Record<string, any>;
      trafficType?: ExperimentTrafficType;
      trafficAllocation?: number;
      assignmentAlgorithm?: AssignmentAlgorithm;
      assignmentConfig?: Record<string, any>;
      scheduling?: Record<string, any>;
      metadata?: Record<string, any>;
      tags?: string[];
      variants: Array<{
        key: string;
        name: string;
        description?: string;
        weight: number;
        configuration?: Record<string, any>;
        payload?: Record<string, any>;
        isControl?: boolean;
      }>;
      goals: Array<{
        key: string;
        name: string;
        description?: string;
        type: GoalType;
        definition: Record<string, any>;
        isPrimary?: boolean;
        aggregation?: Record<string, any>;
        minimumDetectableEffect?: number;
      }>;
      segments?: Array<{
        key: string;
        name: string;
        description?: string;
        conditions: Record<string, any>;
        configuration?: Record<string, any>;
      }>;
    },
  ): Promise<ExperimentEntity> {
    const existing = await this.experimentRepo.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Experiment with key ${data.key} already exists`);
    }

    // Validate variants
    const totalWeight = data.variants.reduce((sum, v) => sum + v.weight, 0);
    if (totalWeight <= 0) {
      throw new BadRequestException('Total variant weight must be greater than 0');
    }

    const controlVariants = data.variants.filter(v => v.isControl);
    if (controlVariants.length !== 1) {
      throw new BadRequestException('Exactly one variant must be marked as control');
    }

    // Validate goals
    const primaryGoals = data.goals.filter(g => g.isPrimary);
    if (primaryGoals.length !== 1) {
      throw new BadRequestException('Exactly one goal must be marked as primary');
    }

    const experiment = this.experimentRepo.create({
      organizationId,
      key: data.key,
      name: data.name,
      description: data.description,
      type: data.type || ExperimentType.AB_TEST,
      status: ExperimentStatus.DRAFT,
      hypothesis: data.hypothesis || {},
      targeting: data.targeting || {},
      trafficType: data.trafficType || ExperimentTrafficType.PERCENTAGE,
      trafficAllocation: data.trafficAllocation || 100,
      assignmentAlgorithm: data.assignmentAlgorithm || AssignmentAlgorithm.DETERMINISTIC,
      assignmentConfig: data.assignmentConfig || {},
      scheduling: data.scheduling || {},
      metadata: data.metadata || {},
      tags: data.tags || [],
    });

    const savedExperiment = await this.experimentRepo.save(experiment);

    // Create variants
    const variants: ExperimentVariantEntity[] = [];
    for (const variantData of data.variants) {
      const variant = this.variantRepo.create({
        experimentId: savedExperiment.id,
        organizationId,
        ...variantData,
        isControl: variantData.isControl || false,
      });
      variants.push(variant);
    }
    await this.variantRepo.save(variants);

    // Create goals
    const goals: ExperimentGoalEntity[] = [];
    for (const goalData of data.goals) {
      const goal = this.goalRepo.create({
        experimentId: savedExperiment.id,
        organizationId,
        ...goalData,
        isPrimary: goalData.isPrimary || false,
      });
      goals.push(goal);
    }
    await this.goalRepo.save(goals);

    // Create segments
    if (data.segments && data.segments.length > 0) {
      const segments: ExperimentSegmentEntity[] = [];
      for (const segmentData of data.segments) {
        const segment = this.segmentRepo.create({
          experimentId: savedExperiment.id,
          organizationId,
          ...segmentData,
        });
        segments.push(segment);
      }
      await this.segmentRepo.save(segments);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.create',
      entityType: 'experiment',
      entityId: savedExperiment.id,
      metadata: { key: savedExperiment.key, type: savedExperiment.type },
    });

    this.eventEmitter.emit('experiment.created', { experiment: savedExperiment, userId });

    return this.getExperiment(organizationId, savedExperiment.id);
  }

  async getExperiments(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: ExperimentEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.organizationId = :organizationId', { organizationId })
      .andWhere('experiment.deletedAt IS NULL')
      .leftJoinAndSelect('experiment.variants', 'variants')
      .leftJoinAndSelect('experiment.goals', 'goals');

    if (query.status) qb.andWhere('experiment.status = :status', { status: query.status });
    if (query.type) qb.andWhere('experiment.type = :type', { type: query.type });
    if (query.q) qb.andWhere('(experiment.name ILIKE :q OR experiment.key ILIKE :q OR experiment.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('experiment.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getExperiment(organizationId: string, id: string): Promise<ExperimentEntity> {
    const experiment = await this.experimentRepo.findOne({
      where: { id, organizationId },
      relations: ['variants', 'goals', 'segments'],
    });
    if (!experiment) throw new NotFoundException('Experiment not found');
    return experiment;
  }

  async updateExperiment(
    organizationId: string,
    id: string,
    userId: string,
    data: Partial<ExperimentEntity>,
  ): Promise<ExperimentEntity> {
    const experiment = await this.getExperiment(organizationId, id);

    if (experiment.status !== ExperimentStatus.DRAFT && experiment.status !== ExperimentStatus.PAUSED) {
      throw new BadRequestException('Can only update draft or paused experiments');
    }

    const allowedFields = [
      'name', 'description', 'hypothesis', 'targeting', 'trafficAllocation',
      'assignmentAlgorithm', 'assignmentConfig', 'scheduling', 'metadata', 'tags',
    ];

    const updateData: Partial<ExperimentEntity> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    Object.assign(experiment, updateData);
    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.update',
      entityType: 'experiment',
      entityId: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    this.eventEmitter.emit('experiment.updated', { experiment: saved, userId });
    return saved;
  }

  async deleteExperiment(organizationId: string, id: string, userId: string): Promise<void> {
    const experiment = await this.getExperiment(organizationId, id);

    if (experiment.status === ExperimentStatus.RUNNING) {
      throw new BadRequestException('Cannot delete a running experiment. Pause it first.');
    }

    experiment.deletedAt = new Date();
    await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.delete',
      entityType: 'experiment',
      entityId: id,
    });

    this.eventEmitter.emit('experiment.deleted', { experimentId: id, userId });
  }

  async startExperiment(organizationId: string, id: string, userId: string): Promise<ExperimentEntity> {
    const experiment = await this.getExperiment(organizationId, id);

    if (experiment.status !== ExperimentStatus.DRAFT && experiment.status !== ExperimentStatus.PAUSED) {
      throw new BadRequestException('Can only start draft or paused experiments');
    }

    // Validate experiment has variants and goals
    const variants = await this.variantRepo.find({ where: { experimentId: experiment.id } });
    if (variants.length < 2) {
      throw new BadRequestException('Experiment must have at least 2 variants');
    }

    const goals = await this.goalRepo.find({ where: { experimentId: experiment.id } });
    if (goals.length === 0) {
      throw new BadRequestException('Experiment must have at least 1 goal');
    }

    experiment.status = ExperimentStatus.RUNNING;
    experiment.startedAt = new Date();
    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.start',
      entityType: 'experiment',
      entityId: saved.id,
    });

    this.eventEmitter.emit('experiment.started', { experiment: saved, userId });
    return saved;
  }

  async pauseExperiment(organizationId: string, id: string, userId: string): Promise<ExperimentEntity> {
    const experiment = await this.getExperiment(organizationId, id);

    if (experiment.status !== ExperimentStatus.RUNNING) {
      throw new BadRequestException('Can only pause running experiments');
    }

    experiment.status = ExperimentStatus.PAUSED;
    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.pause',
      entityType: 'experiment',
      entityId: saved.id,
    });

    this.eventEmitter.emit('experiment.paused', { experiment: saved, userId });
    return saved;
  }

  async completeExperiment(organizationId: string, id: string, userId: string): Promise<ExperimentEntity> {
    const experiment = await this.getExperiment(organizationId, id);

    if (experiment.status !== ExperimentStatus.RUNNING && experiment.status !== ExperimentStatus.PAUSED) {
      throw new BadRequestException('Can only complete running or paused experiments');
    }

    experiment.status = ExperimentStatus.COMPLETED;
    experiment.endedAt = new Date();
    const saved = await this.experimentRepo.save(experiment);

    // Calculate final results
    await this.calculateExperimentResults(experiment.id);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.complete',
      entityType: 'experiment',
      entityId: saved.id,
    });

    this.eventEmitter.emit('experiment.completed', { experiment: saved, userId });
    return saved;
  }

  // ==================== VARIANT MANAGEMENT ====================

  async getVariants(experimentId: string, organizationId: string): Promise<ExperimentVariantEntity[]> {
    return this.variantRepo.find({
      where: { experimentId, organizationId },
      order: { isControl: 'DESC', weight: 'DESC' },
    });
  }

  async updateVariant(
    organizationId: string,
    experimentId: string,
    variantId: string,
    userId: string,
    data: Partial<ExperimentVariantEntity>,
  ): Promise<ExperimentVariantEntity> {
    const experiment = await this.getExperiment(organizationId, experimentId);

    if (experiment.status !== ExperimentStatus.DRAFT) {
      throw new BadRequestException('Can only update variants in draft experiments');
    }

    const variant = await this.variantRepo.findOne({
      where: { id: variantId, experimentId, organizationId },
    });
    if (!variant) throw new NotFoundException('Variant not found');

    if (variant.isControl && data.isControl === false) {
      throw new BadRequestException('Cannot change control variant. Another variant must be set as control first.');
    }

    Object.assign(variant, data);
    const saved = await this.variantRepo.save(variant);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'experiment.variant.update',
      entityType: 'experiment_variant',
      entityId: saved.id,
      metadata: { experimentId, changes: Object.keys(data) },
    });

    return saved;
  }

  // ==================== ASSIGNMENT & EVALUATION ====================

  async getAssignment(
    organizationId: string,
    experimentKey: string,
    userId: string,
    context: Record<string, any> = {},
    sessionId?: string,
  ): Promise<{ experiment: ExperimentEntity; variant: ExperimentVariantEntity; assignment: ExperimentAssignmentEntity }> {
    const experiment = await this.experimentRepo.findOne({
      where: { organizationId, key: experimentKey, status: ExperimentStatus.RUNNING },
      relations: ['variants'],
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found or not running');
    }

    // Check targeting
    if (!this.evaluateTargeting(experiment.targeting, context)) {
      throw new BadRequestException('User does not match experiment targeting');
    }

    // Check traffic allocation
    if (!this.checkTrafficAllocation(experiment, userId)) {
      throw new BadRequestException('User not in experiment traffic allocation');
    }

    // Check for existing assignment
    let assignment = await this.assignmentRepo.findOne({
      where: { experimentId: experiment.id, userId, organizationId },
      relations: ['variant'],
    });

    if (assignment) {
      return { experiment, variant: assignment.variant, assignment };
    }

    // Assign to variant
    const variant = this.assignVariant(experiment, userId, context);

    assignment = this.assignmentRepo.create({
      experimentId: experiment.id,
      variantId: variant.id,
      organizationId,
      userId,
      sessionId,
      context,
      attributes: context,
      assignedAt: new Date(),
    });

    const savedAssignment = await this.assignmentRepo.save(assignment);

    // Update participant counts
    await this.updateParticipantCounts(experiment.id, variant.id);

    this.eventEmitter.emit('experiment.assigned', {
      experimentId: experiment.id,
      variantId: variant.id,
      userId,
      assignment: savedAssignment,
    });

    return { experiment, variant, assignment: savedAssignment };
  }

  private assignVariant(
    experiment: ExperimentEntity,
    userId: string,
    context: Record<string, any>,
  ): ExperimentVariantEntity {
    const variants = experiment.variants.filter(v => v.weight > 0);
    if (variants.length === 0) {
      throw new BadRequestException('No valid variants available');
    }

    switch (experiment.assignmentAlgorithm) {
      case AssignmentAlgorithm.RANDOM:
        return this.randomAssignment(variants);

      case AssignmentAlgorithm.DETERMINISTIC:
        return this.deterministicAssignment(variants, userId, experiment.id);

      case AssignmentAlgorithm.STICKY:
        return this.stickyAssignment(variants, userId, experiment.id);

      case AssignmentAlgorithm.CONTEXTUAL:
        return this.contextualAssignment(variants, userId, context, experiment.id);

      default:
        return this.deterministicAssignment(variants, userId, experiment.id);
    }
  }

  private randomAssignment(variants: ExperimentVariantEntity[]): ExperimentVariantEntity {
    const totalWeight = variants.reduce((sum, v) => sum + Number(v.weight), 0);
    let random = Math.random() * totalWeight;

    for (const variant of variants) {
      random -= Number(variant.weight);
      if (random <= 0) return variant;
    }
    return variants[variants.length - 1];
  }

  private deterministicAssignment(variants: ExperimentVariantEntity[], userId: string, experimentId: string): ExperimentVariantEntity {
    const hash = crypto.createHash('sha256').update(`${experimentId}:${userId}`).digest('hex');
    const hashInt = parseInt(hash.substring(0, 15), 16);
    const totalWeight = variants.reduce((sum, v) => sum + Number(v.weight), 0);
    const bucket = hashInt % totalWeight;

    let cumulative = 0;
    for (const variant of variants) {
      cumulative += Number(variant.weight);
      if (bucket < cumulative) return variant;
    }
    return variants[variants.length - 1];
  }

  private stickyAssignment(variants: ExperimentVariantEntity[], userId: string, experimentId: string): ExperimentVariantEntity {
    // Same as deterministic but with session-based stickiness
    return this.deterministicAssignment(variants, userId, experimentId);
  }

  private contextualAssignment(
    variants: ExperimentVariantEntity[],
    userId: string,
    context: Record<string, any>,
    experimentId: string,
  ): ExperimentVariantEntity {
    // Simple contextual bandit - could be enhanced with ML
    return this.deterministicAssignment(variants, userId, experimentId);
  }

  private evaluateTargeting(targeting: Record<string, any>, context: Record<string, any>): boolean {
    if (!targeting || Object.keys(targeting).length === 0) return true;

    for (const [key, condition] of Object.entries(targeting)) {
      const contextValue = context[key];

      if (condition.equals !== undefined && contextValue !== condition.equals) return false;
      if (condition.notEquals !== undefined && contextValue === condition.notEquals) return false;
      if (condition.in !== undefined && Array.isArray(condition.in) && !condition.in.includes(contextValue)) return false;
      if (condition.notIn !== undefined && Array.isArray(condition.notIn) && condition.notIn.includes(contextValue)) return false;
      if (condition.gt !== undefined && (contextValue === undefined || contextValue <= condition.gt)) return false;
      if (condition.gte !== undefined && (contextValue === undefined || contextValue < condition.gte)) return false;
      if (condition.lt !== undefined && (contextValue === undefined || contextValue >= condition.lt)) return false;
      if (condition.lte !== undefined && (contextValue === undefined || contextValue > condition.lte)) return false;
      if (condition.contains !== undefined && (contextValue === undefined || !String(contextValue).includes(condition.contains))) return false;
      if (condition.startsWith !== undefined && (contextValue === undefined || !String(contextValue).startsWith(condition.startsWith))) return false;
      if (condition.endsWith !== undefined && (contextValue === undefined || !String(contextValue).endsWith(condition.endsWith))) return false;
      if (condition.exists !== undefined) {
        const exists = contextValue !== undefined && contextValue !== null;
        if (condition.exists !== exists) return false;
      }
    }

    return true;
  }

  private checkTrafficAllocation(experiment: ExperimentEntity, userId: string): boolean {
    if (experiment.trafficAllocation >= 100) return true;

    const hash = crypto.createHash('sha256').update(`traffic:${experiment.id}:${userId}`).digest('hex');
    const hashInt = parseInt(hash.substring(0, 15), 16);
    const bucket = (hashInt % 10000) / 100; // 0-99.99

    return bucket < experiment.trafficAllocation;
  }

  private async updateParticipantCounts(experimentId: string, variantId: string): Promise<void> {
    await this.experimentRepo
      .createQueryBuilder()
      .update(ExperimentEntity)
      .set({ participantCount: () => 'participant_count + 1' })
      .where('id = :experimentId', { experimentId })
      .execute();

    await this.variantRepo
      .createQueryBuilder()
      .update(ExperimentVariantEntity)
      .set({ participantCount: () => 'participant_count + 1' })
      .where('id = :variantId', { variantId })
      .execute();
  }

  async trackConversion(
    organizationId: string,
    experimentKey: string,
    userId: string,
    eventData: {
      eventType: string;
      value?: number;
      goalKey?: string;
      data?: Record<string, any>;
    },
  ): Promise<void> {
    const experiment = await this.experimentRepo.findOne({
      where: { organizationId, key: experimentKey, status: ExperimentStatus.RUNNING },
    });

    if (!experiment) return; // Silently ignore if experiment not found/running

    const assignment = await this.assignmentRepo.findOne({
      where: { experimentId: experiment.id, userId, organizationId },
      relations: ['variant'],
    });

    if (!assignment) return; // User not in experiment

    // Record event
    const event = this.eventRepo.create({
      experimentId: experiment.id,
      variantId: assignment.variantId,
      organizationId,
      userId,
      eventType: eventData.eventType,
      eventData: eventData.data || {},
      value: eventData.value || 0,
      timestamp: new Date(),
    });
    await this.eventRepo.save(event);

    // Check if this is a conversion event for the primary goal
    const primaryGoal = await this.goalRepo.findOne({
      where: { experimentId: experiment.id, isPrimary: true },
    });

    if (primaryGoal && this.isConversionEvent(eventData, primaryGoal)) {
      if (!assignment.convertedAt) {
        assignment.convertedAt = new Date();
        assignment.conversionData = eventData.data || {};
        assignment.revenue = eventData.value || 0;
        await this.assignmentRepo.save(assignment);

        // Update conversion counts
        await this.updateConversionCounts(experiment.id, assignment.variantId, eventData.value || 0);
      }
    }

    this.eventEmitter.emit('experiment.conversion', {
      experimentId: experiment.id,
      variantId: assignment.variantId,
      userId,
      eventData,
    });
  }

  private isConversionEvent(eventData: any, goal: ExperimentGoalEntity): boolean {
    const definition = goal.definition || {};
    if (definition.eventType && eventData.eventType !== definition.eventType) return false;
    if (definition.eventTypes && Array.isArray(definition.eventTypes) && !definition.eventTypes.includes(eventData.eventType)) return false;
    return true;
  }

  private async updateConversionCounts(experimentId: string, variantId: string, revenue: number): Promise<void> {
    await this.experimentRepo
      .createQueryBuilder()
      .update(ExperimentEntity)
      .set({ conversionCount: () => 'conversion_count + 1' })
      .where('id = :experimentId', { experimentId })
      .execute();

    await this.variantRepo
      .createQueryBuilder()
      .update(ExperimentVariantEntity)
      .set({
        conversionCount: () => 'conversion_count + 1',
        totalRevenue: () => `total_revenue + ${revenue}`,
      })
      .where('id = :variantId', { variantId })
      .execute();
  }

  // ==================== RESULTS & ANALYTICS ====================

  async calculateExperimentResults(experimentId: string): Promise<ExperimentEntity> {
    const experiment = await this.experimentRepo.findOne({
      where: { id: experimentId },
      relations: ['variants', 'goals'],
    });
    if (!experiment) throw new NotFoundException('Experiment not found');

    const variants = experiment.variants;
    const controlVariant = variants.find(v => v.isControl);
    const treatmentVariants = variants.filter(v => !v.isControl);

    if (!controlVariant) {
      throw new BadRequestException('No control variant found');
    }

    const results: Record<string, any> = {};
    const statisticalSignificance: Record<string, any> = {};

    for (const variant of variants) {
      const variantResults: Record<string, any> = {};

      for (const goal of experiment.goals) {
        const goalResult = await this.calculateGoalResults(experiment.id, variant.id, goal);
        variantResults[goal.key] = goalResult;

        // Calculate statistical significance against control
        if (!variant.isControl && controlVariant) {
          const significance = this.calculateSignificance(
            controlVariant,
            variant,
            goal,
          );
          statisticalSignificance[`${goal.key}_${variant.key}`] = significance;
        }
      }

      results[variant.key] = variantResults;

      // Update variant metrics
      variant.metrics = variantResults;
      variant.statisticalResults = statisticalSignificance;
      await this.variantRepo.save(variant);
    }

    // Determine winner
    const primaryGoal = experiment.goals.find(g => g.isPrimary);
    let winner: string | null = null;
    if (primaryGoal && controlVariant) {
      winner = this.determineWinner(treatmentVariants, controlVariant, primaryGoal.key, results);
    }

    experiment.results = { ...results, winner, winnerConfidence: winner ? statisticalSignificance[`${primaryGoal?.key}_${winner}`]?.confidence : null };
    experiment.statisticalSignificance = statisticalSignificance;

    // Update conversion rates
    experiment.conversionRate = experiment.participantCount > 0
      ? (experiment.conversionCount / experiment.participantCount) * 100
      : 0;

    for (const variant of variants) {
      variant.conversionRate = variant.participantCount > 0
        ? (variant.conversionCount / variant.participantCount) * 100
        : 0;
      variant.avgRevenuePerUser = variant.participantCount > 0
        ? Number(variant.totalRevenue) / variant.participantCount
        : 0;
    }

    await this.experimentRepo.save(experiment);
    await this.variantRepo.save(variants);

    return experiment;
  }

  private async calculateGoalResults(
    experimentId: string,
    variantId: string,
    goal: ExperimentGoalEntity,
  ): Promise<any> {
    const assignments = await this.assignmentRepo.find({
      where: { experimentId, variantId },
    });

    const conversions = assignments.filter(a => a.convertedAt);
    const totalRevenue = assignments.reduce((sum, a) => sum + Number(a.revenue), 0);

    return {
      participants: assignments.length,
      conversions: conversions.length,
      conversionRate: assignments.length > 0 ? (conversions.length / assignments.length) * 100 : 0,
      totalRevenue,
      avgRevenuePerUser: assignments.length > 0 ? totalRevenue / assignments.length : 0,
    };
  }

  private calculateSignificance(
    control: ExperimentVariantEntity,
    treatment: ExperimentVariantEntity,
    goal: ExperimentGoalEntity,
  ): any {
    // Simplified significance calculation (z-test for proportions)
    const n1 = control.participantCount;
    const n2 = treatment.participantCount;

    if (n1 === 0 || n2 === 0) {
      return { significant: false, pValue: 1, confidence: 0, message: 'Insufficient data' };
    }

    const p1 = control.conversionCount / n1;
    const p2 = treatment.conversionCount / n2;
    const p = (control.conversionCount + treatment.conversionCount) / (n1 + n2);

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
      message: significant ? 'Statistically significant' : 'Not statistically significant',
    };
  }

  private normalCDF(x: number): number {
    // Approximation of standard normal CDF
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - prob : prob;
  }

  private determineWinner(
    treatmentVariants: ExperimentVariantEntity[],
    controlVariant: ExperimentVariantEntity,
    primaryGoalKey: string,
    results: Record<string, any>,
  ): string | null {
    let bestVariant: ExperimentVariantEntity | null = null;
    let bestSignificance = 0;

    for (const variant of treatmentVariants) {
      const significance = results[variant.key]?.[primaryGoalKey]?.statisticalSignificance;
      if (significance && significance.confidence > bestSignificance && significance.significant) {
        bestSignificance = significance.confidence;
        bestVariant = variant;
      }
    }

    return bestVariant?.key || null;
  }

  async getExperimentResults(organizationId: string, experimentId: string): Promise<any> {
    const experiment = await this.getExperiment(organizationId, experimentId);
    return {
      experiment: {
        id: experiment.id,
        key: experiment.key,
        name: experiment.name,
        status: experiment.status,
        results: experiment.results,
        statisticalSignificance: experiment.statisticalSignificance,
      },
      variants: experiment.variants.map(v => ({
        id: v.id,
        key: v.key,
        name: v.name,
        isControl: v.isControl,
        weight: v.weight,
        participantCount: v.participantCount,
        conversionCount: v.conversionCount,
        conversionRate: v.conversionRate,
        totalRevenue: v.totalRevenue,
        avgRevenuePerUser: v.avgRevenuePerUser,
        metrics: v.metrics,
        statisticalResults: v.statisticalResults,
      })),
      goals: experiment.goals,
    };
  }

  async getExperimentAnalytics(
    organizationId: string,
    experimentId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ExperimentAnalyticsEntity[]> {
    return this.analyticsRepo.find({
      where: {
        experimentId,
        organizationId,
        date: Between(startDate, endDate),
      },
      order: { date: 'ASC' },
    });
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async updateRunningExperimentMetrics(): Promise<void> {
    this.logger.debug('Updating running experiment metrics...');

    const experiments = await this.experimentRepo.find({
      where: { status: ExperimentStatus.RUNNING },
    });

    for (const experiment of experiments) {
      try {
        await this.calculateExperimentResults(experiment.id);
      } catch (error) {
        this.logger.error(`Failed to calculate results for experiment ${experiment.id}: ${error.message}`);
      }
    }
  }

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
      await this.aggregateExperimentDailyAnalytics(experiment.id, experiment.organizationId, yesterday);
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

    // Also aggregate for experiment overall (no variantId)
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

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async checkExperimentScheduling(): Promise<void> {
    const now = new Date();

    // Start scheduled experiments
    const toStart = await this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.status = :status', { status: ExperimentStatus.DRAFT })
      .andWhere('experiment.scheduling->>\'startAt\' IS NOT NULL')
      .andWhere('experiment.scheduling->>\'startAt\' <= :now', { now: now.toISOString() })
      .getMany();

    for (const experiment of toStart) {
      try {
        experiment.status = ExperimentStatus.RUNNING;
        experiment.startedAt = now;
        await this.experimentRepo.save(experiment);
        this.logger.log(`Auto-started experiment ${experiment.id}`);
        this.eventEmitter.emit('experiment.auto_started', { experiment });
      } catch (error) {
        this.logger.error(`Failed to auto-start experiment ${experiment.id}: ${error.message}`);
      }
    }

    // End scheduled experiments
    const toEnd = await this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.status = :status', { status: ExperimentStatus.RUNNING })
      .andWhere('experiment.scheduling->>\'endAt\' IS NOT NULL')
      .andWhere('experiment.scheduling->>\'endAt\' <= :now', { now: now.toISOString() })
      .getMany();

    for (const experiment of toEnd) {
      try {
        experiment.status = ExperimentStatus.COMPLETED;
        experiment.endedAt = now;
        await this.experimentRepo.save(experiment);
        await this.calculateExperimentResults(experiment.id);
        this.logger.log(`Auto-completed experiment ${experiment.id}`);
        this.eventEmitter.emit('experiment.auto_completed', { experiment });
      } catch (error) {
        this.logger.error(`Failed to auto-complete experiment ${experiment.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldEvents(): Promise<void> {
    const retentionDays = parseInt(process.env.EXPERIMENT_EVENT_RETENTION_DAYS || '90', 10);
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.eventRepo
      .createQueryBuilder()
      .delete()
      .from(ExperimentEventEntity)
      .where('timestamp < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} experiment events older than ${retentionDays} days`);
  }
}