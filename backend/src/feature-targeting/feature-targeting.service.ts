import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  FeatureFlag,
  TargetingRule,
  AudienceSegment,
  FlagEvaluation,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  clampRollout,
  matchRule,
  rolloutBucket,
  EvaluationResult,
  FlagVariant,
} from './targeting-math.util';
import {
  CreateFeatureFlagDto,
  UpdateFeatureFlagDto,
  CreateTargetingRuleDto,
  CreateAudienceSegmentDto,
  EvaluateFlagDto,
} from './dto';

export interface FlagActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Feature flag evaluation, targeting rules, audience segments and rollout. */
@Injectable()
export class FeatureTargetingService {
  private readonly logger = new Logger(FeatureTargetingService.name);

  constructor(
    @InjectRepository(FeatureFlag)
    private readonly flags: Repository<FeatureFlag>,
    @InjectRepository(TargetingRule)
    private readonly rules: Repository<TargetingRule>,
    @InjectRepository(AudienceSegment)
    private readonly segments: Repository<AudienceSegment>,
    @InjectRepository(FlagEvaluation)
    private readonly evaluations: Repository<FlagEvaluation>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): FlagActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: FlagActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Feature flag audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Feature flag event ${topic} failed: ${String(error)}`);
    }
  }

  private async evaluation(
    organizationId: string,
    flagId: string,
    userId: string | undefined,
    variant: FlagVariant,
    reason: 'targeting' | 'rollout' | 'default',
  ): Promise<void> {
    await this.evaluations.save(
      this.evaluations.create({
        organizationId,
        flagId,
        userId: userId ?? null,
        variant,
        reason,
        evaluatedAt: new Date(),
      }),
    );
  }

  private async flagOrThrow(organizationId: string, id: string) {
    const flag = await this.flags.findOne({ where: { id, organizationId } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    return flag;
  }

  async createFlag(userId: string, organizationId: string, input: CreateFeatureFlagDto) {
    const actor = this.actor(userId, organizationId);
    const key = String(input.key || '').trim();
    if (!key) throw new BadRequestException('key is required');
    const duplicate = await this.flags.findOne({ where: { organizationId, key } });
    if (duplicate) throw new ConflictException(`Feature flag ${key} already exists`);
    const rollout = clampRollout(Number(input.rolloutPercentage ?? 0));
    const flag = this.flags.create({
      organizationId,
      key,
      name: String(input.name || '').trim(),
      description: input.description ?? null,
      enabled: Boolean(input.enabled),
      defaultVariant: input.defaultVariant || 'off',
      rolloutPercentage: rollout,
      createdBy: actor.id,
      status: 'draft',
    });
    if (!flag.name) throw new BadRequestException('name is required');
    const saved = await this.flags.save(flag);
    await this.log(actor, 'flag.created', 'feature_flag', saved.id, { key });
    await this.emit(organizationId, 'flag.created', { flag_id: saved.id, key });
    return saved;
  }

  async listFlags(organizationId: string, filters: { status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.flags
      .createQueryBuilder('f')
      .where('f.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('f.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getFlag(organizationId: string, id: string) {
    const flag = await this.flagOrThrow(organizationId, id);
    const [rules, segments] = await Promise.all([
      this.rules.find({ where: { organizationId, flagId: id }, order: { priority: 'DESC' } }),
      this.segments.find({ where: { organizationId } }),
    ]);
    return { ...flag, rules, segments };
  }

  async updateFlag(userId: string, organizationId: string, id: string, input: UpdateFeatureFlagDto) {
    const actor = this.actor(userId, organizationId);
    const flag = await this.flagOrThrow(organizationId, id);
    if (input.name !== undefined) flag.name = String(input.name).trim();
    if (input.description !== undefined) flag.description = input.description;
    if (input.enabled !== undefined) flag.enabled = Boolean(input.enabled);
    if (input.defaultVariant !== undefined) flag.defaultVariant = input.defaultVariant;
    if (input.rolloutPercentage !== undefined) flag.rolloutPercentage = clampRollout(input.rolloutPercentage);
    if (input.status !== undefined) flag.status = input.status;
    const saved = await this.flags.save(flag);
    await this.log(actor, 'flag.updated', 'feature_flag', id, {});
    await this.emit(organizationId, 'flag.updated', { flag_id: id });
    return saved;
  }

  async deleteFlag(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    await this.flagOrThrow(organizationId, id);
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(TargetingRule, { organizationId, flagId: id });
      await manager.delete(FlagEvaluation, { organizationId, flagId: id });
      await manager.delete(FeatureFlag, { id, organizationId });
    });
    await this.log(actor, 'flag.deleted', 'feature_flag', id, {});
    await this.emit(organizationId, 'flag.deleted', { flag_id: id });
    return { deleted: true };
  }

  /** Evaluate a flag for a user/context. Targeting rules first (highest priority wins),
   * then gradual rollout (deterministic bucket), then the default variant. */
  async evaluateFlag(organizationId: string, input: EvaluateFlagDto): Promise<EvaluationResult> {
    const flag = await this.flagOrThrow(organizationId, input.flagId);
    const ctx: Record<string, unknown> = input.context || {};
    const userId = input.userId ?? null;

    if (!flag.enabled) {
      const result: EvaluationResult = {
        variant: 'off',
        enabled: false,
        reason: 'default',
        flagId: flag.id,
        flagKey: flag.key,
      };
      await this.evaluation(organizationId, flag.id, userId, 'off', 'default');
      return result;
    }

    // Targeting rules (highest priority first)
    const rules = await this.rules.find({
      where: { organizationId, flagId: flag.id, enabled: true },
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
    for (const rule of rules) {
      try {
        const conditions: any[] = JSON.parse(rule.conditions || '[]');
        if (matchRule(conditions, ctx)) {
          const result: EvaluationResult = {
            variant: 'on',
            enabled: true,
            reason: 'targeting',
            flagId: flag.id,
            flagKey: flag.key,
          };
          await this.evaluation(organizationId, flag.id, userId, 'on', 'targeting');
          return result;
        }
      } catch {
        // Malformed rule conditions are skipped safely.
      }
    }

    // Gradual rollout (deterministic, sticky per user)
    if (userId && flag.rolloutPercentage > 0) {
      const bucket = rolloutBucket(userId, flag.key);
      const enabled = bucket < flag.rolloutPercentage;
      const variant: FlagVariant = enabled ? 'on' : 'off';
      const result: EvaluationResult = {
        variant,
        enabled,
        reason: 'rollout',
        flagId: flag.id,
        flagKey: flag.key,
        rolloutBucket: bucket,
      };
      await this.evaluation(organizationId, flag.id, userId, variant, 'rollout');
      return result;
    }

    const variant: FlagVariant = flag.defaultVariant;
    const enabled = variant === 'on' && flag.enabled;
    const result: EvaluationResult = {
      variant,
      enabled,
      reason: 'default',
      flagId: flag.id,
      flagKey: flag.key,
    };
    await this.evaluation(organizationId, flag.id, userId, variant, 'default');
    return result;
  }

  async createRule(userId: string, organizationId: string, id: string, input: CreateTargetingRuleDto) {
    const actor = this.actor(userId, organizationId);
    await this.flagOrThrow(organizationId, id);
    const conditions = input.conditions || [];
    if (!conditions.length) throw new BadRequestException('at least one condition is required');
    const priority = input.priority ?? 0;
    const rule = this.rules.create({
      organizationId,
      flagId: id,
      name: String(input.name || '').trim(),
      conditions: JSON.stringify(conditions),
      priority,
      enabled: input.enabled ?? true,
    });
    if (!rule.name) throw new BadRequestException('name is required');
    const saved = await this.rules.save(rule);
    await this.log(actor, 'rule.created', 'targeting_rule', saved.id, { flag_id: id });
    return saved;
  }

  async listRules(organizationId: string, flagId: string) {
    return this.rules.find({
      where: { organizationId, flagId },
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
  }

  async createSegment(userId: string, organizationId: string, input: CreateAudienceSegmentDto) {
    const actor = this.actor(userId, organizationId);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.segments.findOne({ where: { organizationId, name } });
    if (duplicate) throw new ConflictException(`Segment ${name} already exists`);
    const conditions = input.conditions || [];
    if (!conditions.length) throw new BadRequestException('at least one condition is required');
    const segment = this.segments.create({
      organizationId,
      name,
      description: input.description ?? null,
      conditions: JSON.stringify(conditions),
      memberCount: 0,
      enabled: input.enabled ?? true,
    });
    const saved = await this.segments.save(segment);
    await this.log(actor, 'segment.created', 'audience_segment', saved.id, {});
    return saved;
  }

  async listSegments(organizationId: string) {
    return this.segments.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
  }

  async getDashboard(organizationId: string) {
    const [flags, rules, segments, evaluations] = await Promise.all([
      this.flags.find({ where: { organizationId } }),
      this.rules.find({ where: { organizationId } }),
      this.segments.find({ where: { organizationId } }),
      this.evaluations
        .createQueryBuilder('e')
        .where('e.organization_id = :organizationId', { organizationId })
        .orderBy('e.evaluated_at', 'DESC')
        .take(MAX_ROWS)
        .getMany(),
    ]);
    const byFlag = new Map<string, number>();
    for (const e of evaluations) {
      byFlag.set(e.flagId, (byFlag.get(e.flagId) || 0) + 1);
    }
    return {
      flags: {
        total: flags.length,
        active: flags.filter((f) => f.status === 'active' && f.enabled).length,
        draft: flags.filter((f) => f.status === 'draft').length,
        archived: flags.filter((f) => f.status === 'archived').length,
      },
      rules: rules.length,
      segments: segments.length,
      evaluations: evaluations.length,
      recentEvaluations: evaluations.map((e) => ({
        id: e.id,
        flag_id: e.flagId,
        user_id: e.userId,
        variant: e.variant,
        reason: e.reason,
        evaluated_at: e.evaluatedAt,
      })),
      topFlags: [...byFlag.entries()]
        .map(([flagId, count]) => ({ flagId, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }

  async listEvaluations(organizationId: string, flagId?: string) {
    const qb = this.evaluations
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (flagId) qb.andWhere('e.flag_id = :flagId', { flagId });
    return qb.orderBy('e.evaluated_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async rolloutDistribution(organizationId: string, flagId: string) {
    await this.flagOrThrow(organizationId, flagId);
    const rows = await this.evaluations.find({
      where: { organizationId, flagId },
    });
    const total = rows.length;
    const on = rows.filter((r) => r.variant === 'on').length;
    const off = total - on;
    const targeting = rows.filter((r) => r.reason === 'targeting').length;
    const rollout = rows.filter((r) => r.reason === 'rollout').length;
    const defaultReason = rows.filter((r) => r.reason === 'default').length;
    return {
      flagId,
      total,
      on,
      off,
      onPercent: total ? round2((on / total) * 100) : 0,
      byReason: { targeting, rollout, default: defaultReason },
    };
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
