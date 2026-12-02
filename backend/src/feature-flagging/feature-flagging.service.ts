import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  FeatureFlagEntity,
  FeatureFlagType,
  FeatureFlagStatus,
  FeatureFlagVariantEntity,
  FeatureFlagRuleEntity,
  RuleOperator,
  RuleMatchType,
  FeatureFlagEvaluationEntity,
  FeatureFlagSegmentEntity,
  FeatureFlagAuditEntity,
  FeatureFlagEnvironmentEntity,
  EnvironmentType,
} from './entities/feature-flagging.entity';
import { AuditService } from '../audit/audit.service';

function paginate(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class FeatureFlaggingService {
  private readonly logger = new Logger(FeatureFlaggingService.name);

  constructor(
    @InjectRepository(FeatureFlagEntity)
    private readonly flagRepo: Repository<FeatureFlagEntity>,
    @InjectRepository(FeatureFlagVariantEntity)
    private readonly variantRepo: Repository<FeatureFlagVariantEntity>,
    @InjectRepository(FeatureFlagRuleEntity)
    private readonly ruleRepo: Repository<FeatureFlagRuleEntity>,
    @InjectRepository(FeatureFlagEvaluationEntity)
    private readonly evaluationRepo: Repository<FeatureFlagEvaluationEntity>,
    @InjectRepository(FeatureFlagSegmentEntity)
    private readonly segmentRepo: Repository<FeatureFlagSegmentEntity>,
    @InjectRepository(FeatureFlagAuditEntity)
    private readonly auditRepo: Repository<FeatureFlagAuditEntity>,
    @InjectRepository(FeatureFlagEnvironmentEntity)
    private readonly environmentRepo: Repository<FeatureFlagEnvironmentEntity>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== FEATURE FLAG MANAGEMENT ====================

  async createFlag(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      type?: FeatureFlagType;
      defaultValue?: Record<string, any>;
      targeting?: Record<string, any>;
      metadata?: Record<string, any>;
      tags?: string[];
      projectId?: string;
      variants?: Array<{
        key: string;
        name: string;
        description?: string;
        value: Record<string, any>;
        weight: number;
      }>;
    },
  ): Promise<FeatureFlagEntity> {
    const existing = await this.flagRepo.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Feature flag with key ${data.key} already exists`);
    }

    // Validate variants if provided
    if (data.variants && data.variants.length > 0) {
      const totalWeight = data.variants.reduce((sum, v) => sum + v.weight, 0);
      if (Math.abs(totalWeight - 100) > 0.01) {
        throw new BadRequestException('Variant weights must sum to 100');
      }
    }

    const flag = this.flagRepo.create({
      organizationId,
      projectId: data.projectId,
      key: data.key,
      name: data.name,
      description: data.description,
      type: data.type || FeatureFlagType.BOOLEAN,
      status: FeatureFlagStatus.DRAFT,
      defaultValue: data.defaultValue || { enabled: false },
      targeting: data.targeting || {},
      metadata: data.metadata || {},
      tags: data.tags || [],
    });

    const saved = await this.flagRepo.save(flag);

    // Create variants
    if (data.variants && data.variants.length > 0) {
      const variants: FeatureFlagVariantEntity[] = [];
      for (const variantData of data.variants) {
        const variant = this.variantRepo.create({
          flagId: saved.id,
          organizationId,
          ...variantData,
        });
        variants.push(variant);
      }
      await this.variantRepo.save(variants);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.create',
      entityType: 'feature_flag',
      entityId: saved.id,
      metadata: { key: saved.key, type: saved.type },
    });

    await this.logAudit(saved.id, organizationId, userId, 'create', {}, { ...saved });

    this.eventEmitter.emit('feature_flag.created', { flag: saved, userId });

    return this.getFlag(organizationId, saved.id);
  }

  async getFlags(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: FeatureFlagEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.flagRepo
      .createQueryBuilder('flag')
      .where('flag.organizationId = :organizationId', { organizationId })
      .andWhere('flag.deletedAt IS NULL')
      .leftJoinAndSelect('flag.variants', 'variants')
      .leftJoinAndSelect('flag.rules', 'rules');

    if (query.status) qb.andWhere('flag.status = :status', { status: query.status });
    if (query.type) qb.andWhere('flag.type = :type', { type: query.type });
    if (query.projectId) qb.andWhere('flag.projectId = :projectId', { projectId: query.projectId });
    if (query.q) qb.andWhere('(flag.name ILIKE :q OR flag.key ILIKE :q OR flag.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('flag.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getFlag(organizationId: string, id: string): Promise<FeatureFlagEntity> {
    const flag = await this.flagRepo.findOne({
      where: { id, organizationId },
      relations: ['variants', 'rules', 'segments', 'auditLogs'],
    });
    if (!flag) throw new NotFoundException('Feature flag not found');
    return flag;
  }

  async updateFlag(
    organizationId: string,
    id: string,
    userId: string,
    data: Partial<FeatureFlagEntity>,
  ): Promise<FeatureFlagEntity> {
    const flag = await this.getFlag(organizationId, id);
    const oldValue = { ...flag };

    const allowedFields = [
      'name', 'description', 'defaultValue', 'targeting', 'metadata', 'tags', 'status',
    ];

    const updateData: Partial<FeatureFlagEntity> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    Object.assign(flag, updateData);
    const saved = await this.flagRepo.save(flag);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.update',
      entityType: 'feature_flag',
      entityId: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    await this.logAudit(saved.id, organizationId, userId, 'update', oldValue, saved);

    this.eventEmitter.emit('feature_flag.updated', { flag: saved, userId });
    return saved;
  }

  async deleteFlag(organizationId: string, id: string, userId: string): Promise<void> {
    const flag = await this.getFlag(organizationId, id);

    if (flag.status === FeatureFlagStatus.ACTIVE) {
      throw new BadRequestException('Cannot delete active flag. Archive it first.');
    }

    flag.deletedAt = new Date();
    await this.flagRepo.save(flag);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.delete',
      entityType: 'feature_flag',
      entityId: id,
    });

    await this.logAudit(id, organizationId, userId, 'delete', { ...flag }, {});

    this.eventEmitter.emit('feature_flag.deleted', { flagId: id, userId });
  }

  async activateFlag(organizationId: string, id: string, userId: string): Promise<FeatureFlagEntity> {
    const flag = await this.getFlag(organizationId, id);

    if (flag.status !== FeatureFlagStatus.DRAFT && flag.status !== FeatureFlagStatus.ARCHIVED) {
      throw new BadRequestException('Can only activate draft or archived flags');
    }

    flag.status = FeatureFlagStatus.ACTIVE;
    flag.activatedAt = new Date();
    const saved = await this.flagRepo.save(flag);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.activate',
      entityType: 'feature_flag',
      entityId: saved.id,
    });

    await this.logAudit(saved.id, organizationId, userId, 'activate', { status: flag.status }, { status: saved.status });

    this.eventEmitter.emit('feature_flag.activated', { flag: saved, userId });
    return saved;
  }

  async archiveFlag(organizationId: string, id: string, userId: string): Promise<FeatureFlagEntity> {
    const flag = await this.getFlag(organizationId, id);

    if (flag.status !== FeatureFlagStatus.ACTIVE) {
      throw new BadRequestException('Can only archive active flags');
    }

    flag.status = FeatureFlagStatus.ARCHIVED;
    flag.archivedAt = new Date();
    const saved = await this.flagRepo.save(flag);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.archive',
      entityType: 'feature_flag',
      entityId: saved.id,
    });

    await this.logAudit(saved.id, organizationId, userId, 'archive', { status: flag.status }, { status: saved.status });

    this.eventEmitter.emit('feature_flag.archived', { flag: saved, userId });
    return saved;
  }

  // ==================== VARIANT MANAGEMENT ====================

  async getVariants(flagId: string, organizationId: string): Promise<FeatureFlagVariantEntity[]> {
    return this.variantRepo.find({
      where: { flagId, organizationId },
      order: { weight: 'DESC' },
    });
  }

  async createVariant(
    organizationId: string,
    userId: string,
    flagId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      value: Record<string, any>;
      weight: number;
      metadata?: Record<string, any>;
    },
  ): Promise<FeatureFlagVariantEntity> {
    const flag = await this.getFlag(organizationId, flagId);

    if (flag.status !== FeatureFlagStatus.DRAFT) {
      throw new BadRequestException('Can only add variants to draft flags');
    }

    const existing = await this.variantRepo.findOne({
      where: { flagId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Variant with key ${data.key} already exists`);
    }

    // Validate total weight
    const existingVariants = await this.variantRepo.find({ where: { flagId } });
    const totalWeight = existingVariants.reduce((sum, v) => sum + Number(v.weight), 0) + data.weight;
    if (totalWeight > 100) {
      throw new BadRequestException('Total variant weight cannot exceed 100');
    }

    const variant = this.variantRepo.create({
      flagId,
      organizationId,
      ...data,
    });

    const saved = await this.variantRepo.save(variant);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.variant.create',
      entityType: 'feature_flag_variant',
      entityId: saved.id,
      metadata: { flagId, key: saved.key },
    });

    return saved;
  }

  async updateVariant(
    organizationId: string,
    flagId: string,
    variantId: string,
    userId: string,
    data: Partial<FeatureFlagVariantEntity>,
  ): Promise<FeatureFlagVariantEntity> {
    const flag = await this.getFlag(organizationId, flagId);

    if (flag.status !== FeatureFlagStatus.DRAFT) {
      throw new BadRequestException('Can only update variants in draft flags');
    }

    const variant = await this.variantRepo.findOne({
      where: { id: variantId, flagId, organizationId },
    });
    if (!variant) throw new NotFoundException('Variant not found');

    const oldWeight = variant.weight;

    if (data.weight !== undefined) {
      // Validate total weight
      const existingVariants = await this.variantRepo.find({ where: { flagId } });
      const totalWeight = existingVariants
        .filter(v => v.id !== variantId)
        .reduce((sum, v) => sum + Number(v.weight), 0) + data.weight;
      if (totalWeight > 100) {
        throw new BadRequestException('Total variant weight cannot exceed 100');
      }
    }

    Object.assign(variant, data);
    const saved = await this.variantRepo.save(variant);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.variant.update',
      entityType: 'feature_flag_variant',
      entityId: saved.id,
      metadata: { flagId, changes: Object.keys(data) },
    });

    return saved;
  }

  async deleteVariant(
    organizationId: string,
    flagId: string,
    variantId: string,
    userId: string,
  ): Promise<void> {
    const flag = await this.getFlag(organizationId, flagId);

    if (flag.status !== FeatureFlagStatus.DRAFT) {
      throw new BadRequestException('Can only delete variants from draft flags');
    }

    const variant = await this.variantRepo.findOne({
      where: { id: variantId, flagId, organizationId },
    });
    if (!variant) throw new NotFoundException('Variant not found');

    await this.variantRepo.remove(variant);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.variant.delete',
      entityType: 'feature_flag_variant',
      entityId: variantId,
      metadata: { flagId },
    });
  }

  // ==================== RULE MANAGEMENT ====================

  async getRules(flagId: string, organizationId: string): Promise<FeatureFlagRuleEntity[]> {
    return this.ruleRepo.find({
      where: { flagId, organizationId },
      order: { priority: 'DESC' },
      relations: ['variant'],
    });
  }

  async createRule(
    organizationId: string,
    userId: string,
    flagId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      conditions: Record<string, any>;
      matchType?: RuleMatchType;
      variantId?: string;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<FeatureFlagRuleEntity> {
    const flag = await this.getFlag(organizationId, flagId);

    if (data.variantId) {
      const variant = await this.variantRepo.findOne({
        where: { id: data.variantId, flagId },
      });
      if (!variant) throw new NotFoundException('Variant not found');
    }

    const rule = this.ruleRepo.create({
      flagId,
      organizationId,
      ...data,
      matchType: data.matchType || RuleMatchType.ALL,
    });

    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.rule.create',
      entityType: 'feature_flag_rule',
      entityId: saved.id,
      metadata: { flagId, key: saved.key },
    });

    return saved;
  }

  async updateRule(
    organizationId: string,
    flagId: string,
    ruleId: string,
    userId: string,
    data: Partial<FeatureFlagRuleEntity>,
  ): Promise<FeatureFlagRuleEntity> {
    const rule = await this.ruleRepo.findOne({
      where: { id: ruleId, flagId, organizationId },
    });
    if (!rule) throw new NotFoundException('Rule not found');

    Object.assign(rule, data);
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.rule.update',
      entityType: 'feature_flag_rule',
      entityId: saved.id,
      metadata: { flagId, changes: Object.keys(data) },
    });

    return saved;
  }

  async deleteRule(
    organizationId: string,
    flagId: string,
    ruleId: string,
    userId: string,
  ): Promise<void> {
    const rule = await this.ruleRepo.findOne({
      where: { id: ruleId, flagId, organizationId },
    });
    if (!rule) throw new NotFoundException('Rule not found');

    await this.ruleRepo.remove(rule);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.rule.delete',
      entityType: 'feature_flag_rule',
      entityId: ruleId,
      metadata: { flagId },
    });
  }

  // ==================== EVALUATION ====================

  async evaluateFlag(
    organizationId: string,
    flagKey: string,
    userId: string,
    context: Record<string, any> = {},
    environmentId?: string,
    sessionId?: string,
  ): Promise<{
    flag: FeatureFlagEntity;
    variant: FeatureFlagVariantEntity | null;
    value: any;
    matchedRules: string[];
  }> {
    const flag = await this.flagRepo.findOne({
      where: { organizationId, key: flagKey, status: FeatureFlagStatus.ACTIVE },
      relations: ['variants', 'rules'],
    });

    if (!flag) {
      throw new NotFoundException('Feature flag not found or not active');
    }

    // Check targeting
    if (!this.evaluateTargeting(flag.targeting, context)) {
      return {
        flag,
        variant: null,
        value: flag.defaultValue,
        matchedRules: [],
      };
    }

    // Evaluate rules in priority order
    const rules = flag.rules
      .filter(r => r.isActive)
      .sort((a, b) => b.priority - a.priority);

    let matchedVariant: FeatureFlagVariantEntity | null = null;
    const matchedRuleKeys: string[] = [];

    for (const rule of rules) {
      if (this.evaluateRuleConditions(rule.conditions, context, rule.matchType)) {
        matchedRuleKeys.push(rule.key);

        if (rule.variantId) {
          matchedVariant = flag.variants.find(v => v.id === rule.variantId) || null;
        }
        break; // First matching rule wins
      }
    }

    // If no rule matched, use weighted random variant
    if (!matchedVariant && flag.variants.length > 0) {
      matchedVariant = this.selectWeightedVariant(flag.variants, userId, flag.id);
    }

    const value = matchedVariant?.value || flag.defaultValue;

    // Record evaluation
    await this.recordEvaluation(flag, matchedVariant, userId, context, matchedRuleKeys, value, environmentId, sessionId);

    return { flag, variant: matchedVariant, value, matchedRules: matchedRuleKeys };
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

  private evaluateRuleConditions(
    conditions: Record<string, any>,
    context: Record<string, any>,
    matchType: RuleMatchType,
  ): boolean {
    if (!conditions || Object.keys(conditions).length === 0) return true;

    const results: boolean[] = [];

    for (const [key, condition] of Object.entries(conditions)) {
      const contextValue = context[key];
      const operator = condition.operator || RuleOperator.EQUALS;
      const value = condition.value;

      let result = false;

      switch (operator) {
        case RuleOperator.EQUALS:
          result = contextValue === value;
          break;
        case RuleOperator.NOT_EQUALS:
          result = contextValue !== value;
          break;
        case RuleOperator.CONTAINS:
          result = contextValue && String(contextValue).includes(String(value));
          break;
        case RuleOperator.NOT_CONTAINS:
          result = !contextValue || !String(contextValue).includes(String(value));
          break;
        case RuleOperator.STARTS_WITH:
          result = contextValue && String(contextValue).startsWith(String(value));
          break;
        case RuleOperator.ENDS_WITH:
          result = contextValue && String(contextValue).endsWith(String(value));
          break;
        case RuleOperator.GREATER_THAN:
          result = contextValue !== undefined && Number(contextValue) > Number(value);
          break;
        case RuleOperator.LESS_THAN:
          result = contextValue !== undefined && Number(contextValue) < Number(value);
          break;
        case RuleOperator.GREATER_THAN_OR_EQUAL:
          result = contextValue !== undefined && Number(contextValue) >= Number(value);
          break;
        case RuleOperator.LESS_THAN_OR_EQUAL:
          result = contextValue !== undefined && Number(contextValue) <= Number(value);
          break;
        case RuleOperator.IN:
          result = Array.isArray(value) && value.includes(contextValue);
          break;
        case RuleOperator.NOT_IN:
          result = !Array.isArray(value) || !value.includes(contextValue);
          break;
        case RuleOperator.EXISTS:
          result = contextValue !== undefined && contextValue !== null;
          break;
        case RuleOperator.NOT_EXISTS:
          result = contextValue === undefined || contextValue === null;
          break;
        case RuleOperator.REGEX:
          try {
            result = contextValue && new RegExp(String(value)).test(String(contextValue));
          } catch {
            result = false;
          }
          break;
        default:
          result = false;
      }

      results.push(result);
    }

    switch (matchType) {
      case RuleMatchType.ALL:
        return results.every(r => r);
      case RuleMatchType.ANY:
        return results.some(r => r);
      case RuleMatchType.NONE:
        return results.every(r => !r);
      default:
        return false;
    }
  }

  private selectWeightedVariant(
    variants: FeatureFlagVariantEntity[],
    userId: string,
    flagId: string,
  ): FeatureFlagVariantEntity {
    const totalWeight = variants.reduce((sum, v) => sum + Number(v.weight), 0);
    if (totalWeight <= 0) return variants[0];

    // Deterministic selection based on user ID and flag ID
    const hash = crypto.createHash('sha256').update(`${flagId}:${userId}`).digest('hex');
    const hashInt = parseInt(hash.substring(0, 15), 16);
    const bucket = (hashInt % 10000) / 100; // 0-99.99

    let cumulative = 0;
    for (const variant of variants) {
      cumulative += Number(variant.weight);
      if (bucket < cumulative) return variant;
    }
    return variants[variants.length - 1];
  }

  private async recordEvaluation(
    flag: FeatureFlagEntity,
    variant: FeatureFlagVariantEntity | null,
    userId: string,
    context: Record<string, any>,
    matchedRules: string[],
    value: any,
    environmentId?: string,
    sessionId?: string,
  ): Promise<void> {
    const evaluation = this.evaluationRepo.create({
      flagId: flag.id,
      variantId: variant?.id,
      organizationId: flag.organizationId,
      environmentId,
      userId,
      sessionId,
      context,
      matchedRules: { rules: matchedRules },
      result: { value },
      timestamp: new Date(),
    });

    await this.evaluationRepo.save(evaluation);

    // Update counters
    await this.flagRepo
      .createQueryBuilder()
      .update(FeatureFlagEntity)
      .set({
        evaluationCount: () => 'evaluation_count + 1',
        lastEvaluatedAt: () => 'NOW()',
        uniqueUserCount: () => '(SELECT COUNT(DISTINCT user_id) FROM feature_flag_evaluations WHERE flag_id = feature_flags.id)',
      })
      .where('id = :flagId', { flagId: flag.id })
      .execute();

    if (variant) {
      await this.variantRepo
        .createQueryBuilder()
        .update(FeatureFlagVariantEntity)
        .set({
          evaluationCount: () => 'evaluation_count + 1',
          uniqueUserCount: () => '(SELECT COUNT(DISTINCT user_id) FROM feature_flag_evaluations WHERE variant_id = feature_flag_variants.id)',
        })
        .where('id = :variantId', { variantId: variant.id })
        .execute();
    }
  }

  // ==================== SEGMENTS ====================

  async createSegment(
    organizationId: string,
    userId: string,
    flagId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      conditions: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<FeatureFlagSegmentEntity> {
    const flag = await this.getFlag(organizationId, flagId);

    const existing = await this.segmentRepo.findOne({
      where: { flagId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Segment with key ${data.key} already exists`);
    }

    const segment = this.segmentRepo.create({
      flagId,
      organizationId,
      ...data,
    });

    const saved = await this.segmentRepo.save(segment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.segment.create',
      entityType: 'feature_flag_segment',
      entityId: saved.id,
      metadata: { flagId, key: saved.key },
    });

    return saved;
  }

  async getSegments(flagId: string, organizationId: string): Promise<FeatureFlagSegmentEntity[]> {
    return this.segmentRepo.find({
      where: { flagId, organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== ENVIRONMENTS ====================

  async createEnvironment(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      type?: EnvironmentType;
      configuration?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<FeatureFlagEnvironmentEntity> {
    const existing = await this.environmentRepo.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new ConflictException(`Environment with key ${data.key} already exists`);
    }

    const environment = this.environmentRepo.create({
      organizationId,
      ...data,
      type: data.type || EnvironmentType.CUSTOM,
    });

    const saved = await this.environmentRepo.save(environment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'feature_flag.environment.create',
      entityType: 'feature_flag_environment',
      entityId: saved.id,
      metadata: { key: saved.key, type: saved.type },
    });

    return saved;
  }

  async getEnvironments(organizationId: string): Promise<FeatureFlagEnvironmentEntity[]> {
    return this.environmentRepo.find({
      where: { organizationId, isActive: true },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== AUDIT LOG ====================

  private async logAudit(
    flagId: string,
    organizationId: string,
    userId: string,
    action: string,
    oldValue: any,
    newValue: any,
  ): Promise<void> {
    const audit = this.auditRepo.create({
      flagId,
      organizationId,
      userId,
      action,
      oldValue,
      newValue,
      timestamp: new Date(),
    });
    await this.auditRepo.save(audit);
  }

  async getAuditLog(organizationId: string, flagId: string): Promise<FeatureFlagAuditEntity[]> {
    return this.auditRepo.find({
      where: { flagId, organizationId },
      order: { timestamp: 'DESC' },
    });
  }

  // ==================== ANALYTICS ====================

  async getFlagAnalytics(
    organizationId: string,
    flagId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<any> {
    const evaluations = await this.evaluationRepo
      .createQueryBuilder('evaluation')
      .where('evaluation.flagId = :flagId', { flagId })
      .andWhere('evaluation.organizationId = :organizationId', { organizationId })
      .andWhere('evaluation.timestamp BETWEEN :start AND :end', { start: startDate, end: endDate })
      .getMany();

    const totalEvaluations = evaluations.length;
    const uniqueUsers = new Set(evaluations.map(e => e.userId)).size;

    const variantCounts: Record<string, number> = {};
    for (const eval of evaluations) {
      const variantKey = eval.variantId ? eval.variantId : 'default';
      variantCounts[variantKey] = (variantCounts[variantKey] || 0) + 1;
    }

    const dailyStats: Record<string, { evaluations: number; users: number }> = {};
    for (const eval of evaluations) {
      const date = eval.timestamp.toISOString().split('T')[0];
      if (!dailyStats[date]) {
        dailyStats[date] = { evaluations: 0, users: 0 };
      }
      dailyStats[date].evaluations++;
    }

    for (const date of Object.keys(dailyStats)) {
      const dayEvals = evaluations.filter(e => e.timestamp.toISOString().startsWith(date));
      dailyStats[date].users = new Set(dayEvals.map(e => e.userId)).size;
    }

    return {
      totalEvaluations,
      uniqueUsers,
      variantDistribution: variantCounts,
      dailyStats,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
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

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily feature flag analytics...');
    // Implementation would aggregate evaluations into daily stats
  }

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
    }
  }
}