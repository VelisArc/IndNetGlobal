import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  EXPERIMENT_STATUSES,
  ExperimentStatus,
  FeatureExperiment,
  FeatureExperimentEvent,
  FeatureFlag,
  FlagStatus,
} from './entities/experiment.entity';
import { isFlagEnabled, normalizeKey } from './experiment-math.util';

export interface ExperimentActor {
  id: string;
  organization_id: string;
}

export interface CreateFlagInput {
  flag_key?: unknown;
  name?: unknown;
  description?: unknown;
  rollout_percentage?: unknown;
  allowed_roles?: unknown;
}

export interface UpdateFlagInput {
  status?: unknown;
  name?: unknown;
  description?: unknown;
  rollout_percentage?: unknown;
  allowed_roles?: unknown;
}

export interface CreateExperimentInput {
  experiment_key?: unknown;
  key?: unknown;
  name?: unknown;
  description?: unknown;
  status?: unknown;
  variants?: unknown;
  allocation_percentage?: unknown;
}

export interface RecordEventInput {
  experiment_id?: unknown;
  flag_key?: unknown;
  variant?: unknown;
  event_type?: unknown;
  metadata?: unknown;
}

function cleanString(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function percentage(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new Error('Percentage must be between 0 and 100');
  }
  return Math.round(parsed);
}

function encodedRoles(value: unknown): string {
  if (value === undefined || value === null || value === '') return '[]';
  let roles: unknown = value;
  if (typeof value === 'string') {
    try {
      roles = JSON.parse(value);
    } catch {
      roles = value.split(',').map((role) => role.trim()).filter(Boolean);
    }
  }
  if (!Array.isArray(roles)) throw new Error('allowed_roles must be an array of role names');
  return JSON.stringify([...new Set(roles.map((role) => cleanString(role, 60).toLowerCase()))].filter(Boolean));
}

@Injectable()
export class FeatureExperimentsService {
  constructor(
    @InjectRepository(FeatureFlag)
    private readonly flags: Repository<FeatureFlag>,
    @InjectRepository(FeatureExperiment)
    private readonly experiments: Repository<FeatureExperiment>,
    @InjectRepository(FeatureExperimentEvent)
    private readonly events: Repository<FeatureExperimentEvent>,
    private readonly audit: AuditService,
  ) {}

  async listFlags(organizationId: string): Promise<FeatureFlag[]> {
    return this.flags.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createFlag(actor: ExperimentActor, input: CreateFlagInput): Promise<FeatureFlag> {
    const flagKey = normalizeKey(input?.flag_key);
    const name = cleanString(input?.name, 200);
    if (!name) throw new Error('name is required');
    const existing = await this.flags.findOne({
      where: { organization_id: actor.organization_id, flag_key: flagKey },
    });
    if (existing) throw new Error(`Flag '${flagKey}' already exists`);
    const flag = await this.flags.save(
      this.flags.create({
        organization_id: actor.organization_id,
        flag_key: flagKey,
        name,
        description: cleanString(input?.description, 1000),
        status: 'disabled' as FlagStatus,
        rollout_percentage: percentage(input?.rollout_percentage, 100),
        allowed_roles: encodedRoles(input?.allowed_roles),
        created_by: actor.id,
      }),
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'feature_flag.created',
      resource_type: 'feature_flag',
      resource_id: flag.id,
      metadata: { flag_key: flagKey },
    });
    return flag;
  }

  async updateFlag(organizationId: string, actorId: string, id: string, input: UpdateFlagInput): Promise<FeatureFlag> {
    const flag = await this.flags.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!flag) throw new NotFoundException('Feature flag not found');
    if (input?.status !== undefined) {
      const status = cleanString(input.status, 16);
      if (status !== 'enabled' && status !== 'disabled') {
        throw new Error('status must be enabled or disabled');
      }
      flag.status = status as FlagStatus;
    }
    if (input?.name !== undefined) flag.name = cleanString(input.name, 200) || flag.name;
    if (input?.description !== undefined) flag.description = cleanString(input.description, 1000);
    if (input?.rollout_percentage !== undefined) {
      flag.rollout_percentage = percentage(input.rollout_percentage, flag.rollout_percentage);
    }
    if (input?.allowed_roles !== undefined) flag.allowed_roles = encodedRoles(input.allowed_roles);
    const saved = await this.flags.save(flag);
    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'feature_flag.updated',
      resource_type: 'feature_flag',
      resource_id: saved.id,
      metadata: { status: saved.status, rollout_percentage: saved.rollout_percentage },
    });
    return saved;
  }

  async deleteFlag(organizationId: string, actorId: string, id: string): Promise<{ deleted: boolean }> {
    const result = await this.flags.delete({ id, organization_id: organizationId });
    const deleted = Number(result.affected || 0) > 0;
    if (deleted) {
      await this.audit.log({
        organization_id: organizationId,
        actor_user_id: actorId,
        action: 'feature_flag.deleted',
        resource_type: 'feature_flag',
        resource_id: id,
      });
    }
    return { deleted };
  }

  /** Used by /flags/:key/enabled — deliberately never reveals internal config. */
  async isEnabled(
    organizationId: string,
    key: string,
    context: { user_id?: string; roles?: string[]; org?: string } = {},
  ): Promise<{ enabled: boolean }> {
    let flag = await this.flags.findOne({
      where: { organization_id: organizationId, flag_key: normalizeKey(key) },
    });
    if (!flag) {
      flag = await this.flags.findOne({ where: { id: key, organization_id: organizationId } });
    }
    if (!flag) return { enabled: false };
    return {
      enabled: isFlagEnabled(flag, {
        organization_id: context.org || organizationId,
        user_id: context.user_id,
        roles: context.roles,
        flag_key: flag.flag_key,
      } as any),
    };
  }

  async listExperiments(organizationId: string): Promise<FeatureExperiment[]> {
    return this.experiments.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createExperiment(actor: ExperimentActor, input: CreateExperimentInput): Promise<FeatureExperiment> {
    const experimentKey = normalizeKey(input?.experiment_key ?? input?.key);
    const name = cleanString(input?.name, 200) || experimentKey;
    const existing = await this.experiments.findOne({
      where: { organization_id: actor.organization_id, experiment_key: experimentKey },
    });
    if (existing) throw new Error(`Experiment '${experimentKey}' already exists`);
    const status = cleanString(input?.status, 16) || 'draft';
    if (!EXPERIMENT_STATUSES.includes(status as ExperimentStatus)) {
      throw new Error(`status must be one of ${EXPERIMENT_STATUSES.join(', ')}`);
    }
    let variants: string = '[]';
    if (input?.variants !== undefined) {
      variants = typeof input.variants === 'string'
        ? input.variants
        : JSON.stringify(input.variants);
    }
    const experiment = await this.experiments.save(
      this.experiments.create({
        organization_id: actor.organization_id,
        experiment_key: experimentKey,
        name,
        description: cleanString(input?.description, 1000),
        status: status as ExperimentStatus,
        variants,
        allocation_percentage: percentage(input?.allocation_percentage, 100),
        started_at: status === 'running' ? new Date() : null,
        ended_at: null,
      }),
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'experiment.created',
      resource_type: 'feature_experiment',
      resource_id: experiment.id,
      metadata: { experiment_key: experimentKey, status },
    });
    return experiment;
  }

  async updateExperimentStatus(
    organizationId: string,
    actorId: string,
    id: string,
    status: string,
  ): Promise<FeatureExperiment> {
    const experiment = await this.experiments.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!experiment) throw new NotFoundException('Experiment not found');
    const next = cleanString(status, 16);
    if (!EXPERIMENT_STATUSES.includes(next as ExperimentStatus)) {
      throw new Error(`status must be one of ${EXPERIMENT_STATUSES.join(', ')}`);
    }
    experiment.status = next as ExperimentStatus;
    if (next === 'running' && !experiment.started_at) experiment.started_at = new Date();
    if (next === 'completed' || next === 'cancelled') experiment.ended_at = new Date();
    const saved = await this.experiments.save(experiment);
    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'experiment.status_changed',
      resource_type: 'feature_experiment',
      resource_id: saved.id,
      metadata: { status: next },
    });
    return saved;
  }

  async recordEvent(actor: ExperimentActor, input: RecordEventInput): Promise<FeatureExperimentEvent> {
    const eventType = normalizeKey(input?.event_type ?? 'view');
    const experimentId = input?.experiment_id ? String(input.experiment_id) : null;
    if (experimentId) {
      const experiment = await this.experiments.findOne({
        where: { id: experimentId, organization_id: actor.organization_id },
      });
      if (!experiment) throw new NotFoundException('Experiment not found');
    }
    let metadata = '{}';
    if (input?.metadata !== undefined) {
      try {
        metadata = typeof input.metadata === 'string'
          ? input.metadata
          : JSON.stringify(input.metadata);
      } catch {
        metadata = '{}';
      }
    }
    const event = await this.events.save(
      this.events.create({
        organization_id: actor.organization_id,
        experiment_id: experimentId,
        flag_key: cleanString(input?.flag_key, 120).toLowerCase(),
        variant: cleanString(input?.variant, 120),
        event_type: eventType,
        user_id: actor.id,
        org_context: cleanString(actor.organization_id, 64),
        metadata,
      }),
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'experiment_event.recorded',
      resource_type: 'feature_experiment_event',
      resource_id: event.id,
      metadata: { event_type: eventType, variant: event.variant },
    });
    return event;
  }

  async summary(organizationId: string): Promise<{
    flag_count: number;
    enabled_flags: number;
    experiment_count: number;
    running_experiments: number;
    event_count: number;
  }> {
    const [flags, experiments, eventCount] = await Promise.all([
      this.flags.find({ where: { organization_id: organizationId }, select: { status: true } }),
      this.experiments.find({ where: { organization_id: organizationId }, select: { status: true } }),
      this.events.count({ where: { organization_id: organizationId } }),
    ]);
    return {
      flag_count: flags.length,
      enabled_flags: flags.filter((flag) => flag.status === 'enabled').length,
      experiment_count: experiments.length,
      running_experiments: experiments.filter((experiment) => experiment.status === 'running').length,
      event_count: eventCount,
    };
  }
}
