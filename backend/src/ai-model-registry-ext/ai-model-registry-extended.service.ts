import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, FindOptionsWhere, Repository } from 'typeorm';

import {
  ModelMonitoringConfig,
  ModelPerformanceSnapshot,
  MonitoringStatus,
} from './entities/model-monitoring.entity';
import {
  ModelRetrainingJob,
  ModelAutoRetrainPolicy,
  RetrainingStatus,
} from './entities/model-retraining.entity';
import {
  ModelGovernanceRequirement,
  ModelComplianceAudit,
  ModelAccessLog,
  RiskLevel,
} from './entities/model-governance.entity';
import {
  ModelCost,
  CostOptimizationRecommendation,
  ModelPricingTier,
} from './entities/model-costs.entity';

type AnyDto = Record<string, any>;

@Injectable()
export class AiModelRegistryExtendedService {
  constructor(
    @InjectRepository(ModelMonitoringConfig)
    private readonly monitoringRepository: Repository<ModelMonitoringConfig>,
    @InjectRepository(ModelPerformanceSnapshot)
    private readonly snapshotRepository: Repository<ModelPerformanceSnapshot>,
    @InjectRepository(ModelRetrainingJob)
    private readonly retrainingRepository: Repository<ModelRetrainingJob>,
    @InjectRepository(ModelAutoRetrainPolicy)
    private readonly retrainPolicyRepository: Repository<ModelAutoRetrainPolicy>,
    @InjectRepository(ModelGovernanceRequirement)
    private readonly governanceRepository: Repository<ModelGovernanceRequirement>,
    @InjectRepository(ModelComplianceAudit)
    private readonly auditRepository: Repository<ModelComplianceAudit>,
    @InjectRepository(ModelAccessLog)
    private readonly accessLogRepository: Repository<ModelAccessLog>,
    @InjectRepository(ModelCost)
    private readonly costRepository: Repository<ModelCost>,
    @InjectRepository(CostOptimizationRecommendation)
    private readonly recommendationRepository: Repository<CostOptimizationRecommendation>,
    @InjectRepository(ModelPricingTier)
    private readonly pricingTierRepository: Repository<ModelPricingTier>,
  ) {}

  // ==================== MONITORING ====================

  async createMonitoringConfig(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
    _userId?: string,
  ): Promise<ModelMonitoringConfig> {
    const existing = await this.monitoringRepository.findOne({
      where: { organization_id: organizationId, model_id: modelId },
    });
    if (existing) {
      Object.assign(existing, dto);
      return this.monitoringRepository.save(existing);
    }
    return this.monitoringRepository.save(
      this.monitoringRepository.create({
        ...dto,
        organization_id: organizationId,
        model_id: modelId,
        status: dto.status || MonitoringStatus.ACTIVE,
      }),
    );
  }

  async getMonitoringConfig(
    organizationId: string,
    modelId: string,
  ): Promise<ModelMonitoringConfig | null> {
    return this.monitoringRepository.findOne({
      where: { organization_id: organizationId, model_id: modelId },
    });
  }

  async updateMonitoringConfig(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
  ): Promise<ModelMonitoringConfig> {
    const config = await this.getMonitoringConfig(organizationId, modelId);
    if (!config) throw new NotFoundException('Monitoring configuration not found');
    Object.assign(config, dto);
    return this.monitoringRepository.save(config);
  }

  async deleteMonitoringConfig(organizationId: string, modelId: string): Promise<void> {
    await this.monitoringRepository.delete({
      organization_id: organizationId,
      model_id: modelId,
    });
  }

  async recordPerformanceSnapshot(
    organizationId: string,
    dto: AnyDto,
  ): Promise<ModelPerformanceSnapshot> {
    return this.snapshotRepository.save(
      this.snapshotRepository.create({
        ...dto,
        organization_id: organizationId,
        timestamp: dto.timestamp ? new Date(dto.timestamp) : new Date(),
      }),
    );
  }

  async getPerformanceHistory(
    organizationId: string,
    modelId: string,
    options: { limit?: number; from?: Date; to?: Date } = {},
  ): Promise<ModelPerformanceSnapshot[]> {
    const timestamp =
      options.from && options.to
        ? Between(options.from, options.to)
        : options.from
          ? Between(options.from, new Date())
          : undefined;
    const where: FindOptionsWhere<ModelPerformanceSnapshot> = {
      organization_id: organizationId,
      model_id: modelId,
      ...(timestamp ? { timestamp } : {}),
    };
    return this.snapshotRepository.find({
      where,
      order: { timestamp: 'DESC' },
      take: options.limit ?? 100,
    });
  }

  // ==================== RETRAINING ====================

  async createRetrainingJob(
    organizationId: string,
    dto: AnyDto,
    _userId?: string,
  ): Promise<ModelRetrainingJob> {
    return this.retrainingRepository.save(
      this.retrainingRepository.create({
        ...dto,
        organization_id: organizationId,
        status: dto.status || RetrainingStatus.PENDING,
      }),
    );
  }

  async listRetrainingJobs(
    organizationId: string,
    filters: AnyDto = {},
  ): Promise<ModelRetrainingJob[]> {
    const where: FindOptionsWhere<ModelRetrainingJob> = {
      organization_id: organizationId,
    };
    if (filters.model_id) where.model_id = filters.model_id;
    if (filters.status) where.status = filters.status;
    return this.retrainingRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: filters.limit ? Number(filters.limit) : 100,
    });
  }

  async getRetrainingJob(organizationId: string, id: string): Promise<ModelRetrainingJob> {
    const job = await this.retrainingRepository.findOne({
      where: { organization_id: organizationId, id },
    });
    if (!job) throw new NotFoundException('Retraining job not found');
    return job;
  }

  async updateRetrainingJob(
    organizationId: string,
    id: string,
    dto: AnyDto,
  ): Promise<ModelRetrainingJob> {
    const job = await this.getRetrainingJob(organizationId, id);
    Object.assign(job, dto);
    return this.retrainingRepository.save(job);
  }

  async cancelRetrainingJob(
    organizationId: string,
    id: string,
  ): Promise<ModelRetrainingJob> {
    const job = await this.getRetrainingJob(organizationId, id);
    job.status = RetrainingStatus.CANCELLED;
    job.completed_at = new Date();
    return this.retrainingRepository.save(job);
  }

  async createAutoRetrainPolicy(
    organizationId: string,
    dto: AnyDto,
    _userId?: string,
  ): Promise<ModelAutoRetrainPolicy> {
    const existing = await this.retrainPolicyRepository.findOne({
      where: { organization_id: organizationId, model_id: dto.model_id },
    });
    if (existing) {
      Object.assign(existing, dto);
      return this.retrainPolicyRepository.save(existing);
    }
    return this.retrainPolicyRepository.save(
      this.retrainPolicyRepository.create({ ...dto, organization_id: organizationId }),
    );
  }

  async getAutoRetrainPolicy(
    organizationId: string,
    modelId: string,
  ): Promise<ModelAutoRetrainPolicy | null> {
    return this.retrainPolicyRepository.findOne({
      where: { organization_id: organizationId, model_id: modelId },
    });
  }

  // ==================== GOVERNANCE ====================

  async createGovernanceRequirements(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
    _userId?: string,
  ): Promise<ModelGovernanceRequirement> {
    const existing = await this.governanceRepository.findOne({
      where: { organization_id: organizationId, model_id: modelId },
    });
    if (existing) {
      Object.assign(existing, dto);
      return this.governanceRepository.save(existing);
    }
    return this.governanceRepository.save(
      this.governanceRepository.create({
        ...dto,
        organization_id: organizationId,
        model_id: modelId,
        risk_level: dto.risk_level || RiskLevel.MEDIUM,
      }),
    );
  }

  async getGovernanceRequirements(
    organizationId: string,
    modelId: string,
  ): Promise<ModelGovernanceRequirement | null> {
    return this.governanceRepository.findOne({
      where: { organization_id: organizationId, model_id: modelId },
    });
  }

  async updateGovernanceRequirements(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
  ): Promise<ModelGovernanceRequirement> {
    const requirements = await this.getGovernanceRequirements(organizationId, modelId);
    if (!requirements) {
      return this.createGovernanceRequirements(organizationId, modelId, dto);
    }
    Object.assign(requirements, dto);
    return this.governanceRepository.save(requirements);
  }

  async createComplianceAudit(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
    _userId?: string,
  ): Promise<ModelComplianceAudit> {
    return this.auditRepository.save(
      this.auditRepository.create({
        ...dto,
        organization_id: organizationId,
        model_id: modelId,
        audit_date: dto.audit_date ? new Date(dto.audit_date) : new Date(),
      }),
    );
  }

  async listComplianceAudits(
    organizationId: string,
    modelId: string,
  ): Promise<ModelComplianceAudit[]> {
    return this.auditRepository.find({
      where: { organization_id: organizationId, model_id: modelId },
      order: { audit_date: 'DESC' },
    });
  }

  async logModelAccess(organizationId: string, userId: string, dto: AnyDto): Promise<ModelAccessLog> {
    return this.accessLogRepository.save(
      this.accessLogRepository.create({
        ...dto,
        organization_id: organizationId,
        user_id: userId,
        access_time: dto.access_time ? new Date(dto.access_time) : new Date(),
      }),
    );
  }

  // ==================== COST MANAGEMENT ====================

  async recordModelCost(organizationId: string, dto: AnyDto): Promise<ModelCost> {
    return this.costRepository.save(
      this.costRepository.create({ ...dto, organization_id: organizationId }),
    );
  }

  async getCostReport(organizationId: string, query: AnyDto = {}): Promise<AnyDto> {
    const qb = this.costRepository
      .createQueryBuilder('cost')
      .where('cost.organization_id = :organizationId', { organizationId });

    if (query.model_id) {
      qb.andWhere('cost.model_id = :modelId', { modelId: query.model_id });
    }
    if (query.from) {
      qb.andWhere('cost.period_start >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('cost.period_end <= :to', { to: new Date(query.to) });
    }

    const rows = await qb
      .select('cost.model_id', 'model_id')
      .addSelect('cost.cost_type', 'cost_type')
      .addSelect('SUM(cost.amount_usd)', 'total_usd')
      .groupBy('cost.model_id')
      .addGroupBy('cost.cost_type')
      .getRawMany();

    const totalUsd = rows.reduce((sum, row) => sum + Number(row.total_usd || 0), 0);
    return { organization_id: organizationId, total_usd: totalUsd, breakdown: rows };
  }

  async createCostOptimizationRecommendation(
    organizationId: string,
    dto: AnyDto,
  ): Promise<CostOptimizationRecommendation> {
    return this.recommendationRepository.save(
      this.recommendationRepository.create({
        ...dto,
        organization_id: organizationId,
        status: dto.status || 'open',
      }),
    );
  }

  async listCostOptimizationRecommendations(
    organizationId: string,
    filters: AnyDto = {},
  ): Promise<CostOptimizationRecommendation[]> {
    const where: FindOptionsWhere<CostOptimizationRecommendation> = {
      organization_id: organizationId,
    };
    if (filters.model_id) where.model_id = filters.model_id;
    if (filters.status) where.status = filters.status;
    return this.recommendationRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: filters.limit ? Number(filters.limit) : 100,
    });
  }

  async createPricingTier(
    organizationId: string,
    modelId: string,
    dto: AnyDto,
  ): Promise<ModelPricingTier> {
    return this.pricingTierRepository.save(
      this.pricingTierRepository.create({
        ...dto,
        organization_id: organizationId,
        model_id: modelId,
      }),
    );
  }
}
