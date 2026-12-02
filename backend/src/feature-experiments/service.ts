import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FeatureFlag,
  Experiment,
  ExperimentEvent,
  FlagStatus,
} from './entities';

@Injectable()
export class FeatureExperimentsService {
  constructor(
    @InjectRepository(FeatureFlag)
    private readonly flagRepo: Repository<FeatureFlag>,
    @InjectRepository(Experiment)
    private readonly experimentRepo: Repository<Experiment>,
    @InjectRepository(ExperimentEvent)
    private readonly eventRepo: Repository<ExperimentEvent>,
  ) {}

  async listFlags(): Promise<FeatureFlag[]> {
    return this.flagRepo.find({ order: { created_at: 'DESC' } });
  }

  async createFlag(data: any, actorId: string): Promise<FeatureFlag> {
    if (data.flag_key) {
      const existing = await this.flagRepo.findOne({
        where: { flag_key: data.flag_key },
      });
      if (existing) throw new BadRequestException('Flag key already exists');
    }
    const flag = this.flagRepo.create({
      flag_key: data.flag_key,
      name: data.name,
      description: data.description ?? null,
      status: 'disabled' as FlagStatus,
      rollout_stage: data.rollout_stage ?? 'off',
      target_roles: data.target_roles ?? [],
      target_organizations: data.target_organizations ?? [],
      rollout_rule: data.rollout_rule ?? null,
      is_permanent: data.is_permanent ?? false,
      expires_at: data.expires_at ?? null,
      created_by: actorId,
    });
    return this.flagRepo.save(flag);
  }

  async updateFlag(id: string, data: any): Promise<FeatureFlag> {
    const flag = await this.flagRepo.findOne({ where: { id } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    Object.assign(flag, data);
    return this.flagRepo.save(flag);
  }

  async deleteFlag(id: string): Promise<void> {
    const flag = await this.flagRepo.findOne({ where: { id } });
    if (!flag) throw new NotFoundException('Feature flag not found');
    await this.flagRepo.remove(flag);
  }

  async isEnabled(flagKey: string, organizationId?: string, roles?: string[]): Promise<boolean> {
    const flag = await this.flagRepo.findOne({ where: { flag_key: flagKey } });
    if (!flag || flag.status !== 'enabled') return false;
    if (flag.expires_at && new Date(flag.expires_at) <= new Date()) return false;
    if (roles && roles.length && flag.target_roles.length) {
      if (!roles.some((r) => flag.target_roles.includes(r))) return false;
    }
    return true;
  }

  async listExperiments(): Promise<Experiment[]> {
    return this.experimentRepo.find({ order: { created_at: 'DESC' } });
  }

  async createExperiment(data: any, actorId: string): Promise<Experiment> {
    const exp = this.experimentRepo.create({
      name: data.name,
      hypothesis: data.hypothesis ?? null,
      status: 'draft',
      variants: data.variants ?? {},
      target_roles: data.target_roles ?? [],
      target_organizations: data.target_organizations ?? [],
      traffic_percentage: data.traffic_percentage ?? 100,
      metrics: data.metrics ?? {},
      created_by: actorId,
    });
    return this.experimentRepo.save(exp);
  }

  async recordEvent(data: any): Promise<ExperimentEvent> {
    const evt = this.eventRepo.create({
      experiment_id: data.experiment_id,
      variant: data.variant,
      user_id: data.user_id,
      event_name: data.event_name,
      properties: data.properties ?? {},
    });
    return this.eventRepo.save(evt);
  }
}
