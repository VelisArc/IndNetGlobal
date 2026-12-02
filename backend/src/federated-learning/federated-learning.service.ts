import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { FederatedModel, ModelStatus, ModelType, PrivacyLevel } from './entities/federated-model.entity';
import { TrainingRound, RoundStatus } from './entities/training-round.entity';
import { ModelUpdate, UpdateStatus } from './entities/model-update.entity';
import { ParticipantNode, NodeStatus, NodeType } from './entities/participant-node.entity';
import { AggregationJob, AggregationStatus, AggregationAlgorithm } from './entities/aggregation-job.entity';

export interface ModelSummary {
  total_models: number;
  by_status: Record<ModelStatus, number>;
  by_type: Record<ModelType, number>;
  active_models: number;
  deployed_models: number;
}

export interface RoundSummary {
  total_rounds: number;
  by_status: Record<RoundStatus, number>;
  active_rounds: number;
  completed_rounds: number;
}

export interface UpdateSummary {
  total_updates: number;
  by_status: Record<UpdateStatus, number>;
  pending_updates: number;
  aggregated_updates: number;
}

export interface NodeSummary {
  total_nodes: number;
  by_status: Record<NodeStatus, number>;
  active_nodes: number;
  offline_nodes: number;
}

export interface AggregationSummary {
  total_jobs: number;
  by_status: Record<AggregationStatus, number>;
  pending_jobs: number;
  completed_jobs: number;
}

@Injectable()
export class FederatedLearningService {
  private readonly logger = new Logger(FederatedLearningService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(FederatedModel)
    private readonly modelRepo: Repository<FederatedModel>,
    @InjectRepository(TrainingRound)
    private readonly roundRepo: Repository<TrainingRound>,
    @InjectRepository(ModelUpdate)
    private readonly updateRepo: Repository<ModelUpdate>,
    @InjectRepository(ParticipantNode)
    private readonly nodeRepo: Repository<ParticipantNode>,
    @InjectRepository(AggregationJob)
    private readonly aggregationRepo: Repository<AggregationJob>,
    private readonly audit: AuditService,
    @Inject(WebhooksService) private readonly webhooks?: WebhooksService,
  ) {}

  private async log(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`FL audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    orgId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`FL event ${topic} failed: ${String(error)}`);
    }
  }

  // ============================================================
  // Federated Models
  // ============================================================

  async createModel(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<FederatedModel> {
    const existing = await this.modelRepo.findOne({
      where: { model_code: dto.model_code, organization_id: orgId, is_active: true },
    });
    if (existing) {
      throw new ConflictException(`Model code ${dto.model_code} already exists`);
    }

    const model = this.modelRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      model_code: dto.model_code,
      model_type: dto.model_type,
      status: ModelStatus.DRAFT,
      algorithm: dto.algorithm || null,
      hyperparameters: dto.hyperparameters || {},
      architecture: dto.architecture || {},
      privacy_level: dto.privacy_level || PrivacyLevel.NONE,
      privacy_config: dto.privacy_config || {},
      tags: dto.tags || [],
      metadata: dto.metadata || {},
      created_by: actorId || '',
    } as any);

    const saved: FederatedModel = await this.modelRepo.save(model);
    await this.log(orgId, actorId, 'fl.model.created', 'fl_federated_model', saved.id, {
      model_code: saved.model_code,
      type: saved.model_type,
    });
    await this.emit(orgId, 'fl.model.created', {
      model_id: saved.id,
      model_code: saved.model_code,
      status: saved.status,
    });
    return saved;
  }

  async listModels(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: ModelStatus;
      model_type?: ModelType;
      search?: string;
      tag?: string;
      is_active?: boolean;
    },
  ): Promise<{ models: FederatedModel[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.modelRepo.createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('m.status = :status', { status: query.status });
    if (query.model_type) qb.andWhere('m.model_type = :type', { type: query.model_type });
    if (query.tag) qb.andWhere('m.tags @> :tag', { tag: JSON.stringify([query.tag]) });
    if (query.is_active !== undefined) {
      qb.andWhere('m.is_active = :isActive', { isActive: query.is_active });
    }
    if (query.search) {
      qb.andWhere('(m.name ILIKE :search OR m.model_code ILIKE :search OR m.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('m.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { models: items, total };
  }

  async getModel(orgId: string, id: string): Promise<FederatedModel> {
    const model = await this.modelRepo.findOne({
      where: { id, organization_id: orgId, is_active: true },
    });
    if (!model) throw new NotFoundException('Federated model not found');
    return model;
  }

  async updateModel(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<FederatedModel> {
    const model = await this.getModel(orgId, id);

    const allowed = [
      'name', 'description', 'algorithm', 'hyperparameters', 'architecture',
      'privacy_config', 'tags', 'metadata',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) {
        (model as any)[key] = dto[key];
      }
    }

    const saved = await this.modelRepo.save(model);
    await this.log(orgId, actorId, 'fl.model.updated', 'fl_federated_model', id, {
      changes: Object.keys(dto),
    });
    return saved;
  }

  async deleteModel(orgId: string, id: string, actorId?: string): Promise<{ deleted: boolean }> {
    const model = await this.getModel(orgId, id);
    model.isActive = false;
    await this.modelRepo.save(model);
    await this.log(orgId, actorId, 'fl.model.deleted', 'fl_federated_model', id, {
      model_code: model.model_code,
    });
    return { deleted: true };
  }

  async getModelSummary(orgId: string): Promise<ModelSummary> {
    const models = await this.modelRepo.find({
      where: { organization_id: orgId, is_active: true },
    });

    const byStatus: Record<ModelStatus, number> = {
      draft: 0,
      training: 0,
      ready: 0,
      deployed: 0,
      deprecated: 0,
      archived: 0,
    };
    const byType: Record<ModelType, number> = {
      classification: 0,
      regression: 0,
      clustering: 0,
      recommendation: 0,
      anomaly_detection: 0,
      nlp: 0,
      time_series: 0,
    };

    let activeCount = 0;
    let deployedCount = 0;

    for (const m of models) {
      byStatus[m.status] = (byStatus[m.status] || 0) + 1;
      byType[m.modelType] = (byType[m.modelType] || 0) + 1;
      if (m.status === ModelStatus.READY || m.status === ModelStatus.DEPLOYED) activeCount++;
      if (m.status === ModelStatus.DEPLOYED) deployedCount++;
    }

    return {
      total_models: models.length,
      by_status: byStatus,
      by_type: byType,
      active_models: activeCount,
      deployed_models: deployedCount,
    };
  }

  // ============================================================
  // Training Rounds
  // ============================================================

  async createRound(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<TrainingRound> {
    const model = await this.modelRepo.findOne({
      where: { id: dto.model_id, organization_id: orgId, is_active: true },
    });
    if (!model) throw new NotFoundException('Federated model not found');

    const lastRound = await this.roundRepo.findOne({
      where: { organization_id: orgId, model_id: dto.model_id },
      order: { round_number: 'DESC' },
    });
    const roundNumber = lastRound ? lastRound.roundNumber + 1 : 1;

    const round = this.roundRepo.create({
      organization_id: orgId,
      model_id: dto.model_id,
      model_name: model.name,
      round_number: roundNumber,
      status: RoundStatus.PENDING,
      configuration: dto.configuration || {},
      participant_count: dto.participant_count || 0,
      deadline_at: dto.deadline_at || null,
    } as any);

    const saved: TrainingRound = await this.roundRepo.save(round);
    await this.log(orgId, actorId, 'fl.round.created', 'fl_training_round', saved.id, {
      model_id: dto.model_id,
      round_number: roundNumber,
    });
    await this.emit(orgId, 'fl.round.created', {
      round_id: saved.id,
      model_id: dto.model_id,
      round_number: saved.roundNumber,
      status: saved.status,
    });
    return saved;
  }

  async listRounds(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: RoundStatus;
      model_id?: string;
      search?: string;
    },
  ): Promise<{ rounds: TrainingRound[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.roundRepo.createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.model_id) qb.andWhere('r.model_id = :modelId', { modelId: query.model_id });
    if (query.search) {
      qb.andWhere('(r.model_name ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('r.round_number', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { rounds: items, total };
  }

  async getRoundSummary(orgId: string): Promise<RoundSummary> {
    const rounds = await this.roundRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<RoundStatus, number> = {
      pending: 0,
      in_progress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };

    let activeCount = 0;
    let completedCount = 0;

    for (const r of rounds) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      if (r.status === RoundStatus.IN_PROGRESS) activeCount++;
      if (r.status === RoundStatus.COMPLETED) completedCount++;
    }

    return {
      total_rounds: rounds.length,
      by_status: byStatus,
      active_rounds: activeCount,
      completed_rounds: completedCount,
    };
  }

  // ============================================================
  // Model Updates
  // ============================================================

  async submitUpdate(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ModelUpdate> {
    const round = await this.roundRepo.findOne({
      where: { id: dto.round_id, organization_id: orgId },
    });
    if (!round) throw new NotFoundException('Training round not found');

    const existing = await this.updateRepo.findOne({
      where: { round_id: dto.round_id, participant_id: dto.participant_id },
    });
    if (existing) {
      throw new ConflictException('Model update already submitted for this round and participant');
    }

    const update = this.updateRepo.create({
      organization_id: orgId,
      round_id: dto.round_id,
      round_number: round.roundNumber,
      participant_id: dto.participant_id,
      participant_name: dto.participant_name || null,
      model_id: dto.model_id || null,
      model_name: dto.model_name || null,
      status: UpdateStatus.PENDING,
      update_blob_url: dto.update_blob_url || null,
      update_size_bytes: dto.update_size_bytes || 0,
      local_metrics: dto.local_metrics || {},
      local_accuracy: dto.local_accuracy || 0,
      local_loss: dto.local_loss || 0,
      data_samples: dto.data_samples || 0,
      dp_noise_added: dto.dp_noise_added || {},
      metadata: dto.metadata || {},
      submitted_at: new Date(),
    } as any);

    const saved: ModelUpdate = await this.updateRepo.save(update);
    await this.log(orgId, actorId, 'fl.update.submitted', 'fl_model_update', saved.id, {
      round_id: dto.round_id,
      participant_id: dto.participant_id,
    });
    await this.emit(orgId, 'fl.update.submitted', {
      update_id: saved.id,
      round_id: dto.round_id,
      participant_id: dto.participant_id,
      status: saved.status,
    });
    return saved;
  }

  async listUpdates(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: UpdateStatus;
      round_id?: string;
      participant_id?: string;
      search?: string;
    },
  ): Promise<{ updates: ModelUpdate[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.updateRepo.createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('u.status = :status', { status: query.status });
    if (query.round_id) qb.andWhere('u.round_id = :roundId', { roundId: query.round_id });
    if (query.participant_id) {
      qb.andWhere('u.participant_id = :participantId', { participantId: query.participant_id });
    }
    if (query.search) {
      qb.andWhere('(u.participant_name ILIKE :search OR u.model_name ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('u.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { updates: items, total };
  }

  async getUpdateSummary(orgId: string): Promise<UpdateSummary> {
    const updates = await this.updateRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<UpdateStatus, number> = {
      pending: 0,
      submitted: 0,
      validated: 0,
      rejected: 0,
      aggregated: 0,
    };

    let pendingCount = 0;
    let aggregatedCount = 0;

    for (const u of updates) {
      byStatus[u.status] = (byStatus[u.status] || 0) + 1;
      if (u.status === UpdateStatus.PENDING || u.status === UpdateStatus.SUBMITTED) pendingCount++;
      if (u.status === UpdateStatus.AGGREGATED) aggregatedCount++;
    }

    return {
      total_updates: updates.length,
      by_status: byStatus,
      pending_updates: pendingCount,
      aggregated_updates: aggregatedCount,
    };
  }

  // ============================================================
  // Participant Nodes
  // ============================================================

  async createNode(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ParticipantNode> {
    const existing = await this.nodeRepo.findOne({
      where: { node_id: dto.node_id, is_active: true },
    });
    if (existing) {
      throw new ConflictException(`Node with ID ${dto.node_id} already exists`);
    }

    const node = this.nodeRepo.create({
      organization_id: orgId,
      node_id: dto.node_id,
      name: dto.name,
      description: dto.description || null,
      node_type: dto.node_type,
      status: NodeStatus.ACTIVE,
      endpoint_url: dto.endpoint_url || null,
      capabilities: dto.capabilities || [],
      hardware_specs: dto.hardware_specs || {},
      location: dto.location || {},
      metadata: dto.metadata || {},
      created_by: actorId || '',
    } as any);

    const saved: ParticipantNode = await this.nodeRepo.save(node);
    await this.log(orgId, actorId, 'fl.node.created', 'fl_participant_node', saved.id, {
      node_id: saved.node_id,
      type: saved.node_type,
    });
    await this.emit(orgId, 'fl.node.created', {
      node_id: saved.node_id,
      name: saved.name,
      type: saved.node_type,
    });
    return saved;
  }

  async listNodes(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: NodeStatus;
      node_type?: NodeType;
      search?: string;
      is_active?: boolean;
    },
  ): Promise<{ nodes: ParticipantNode[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.nodeRepo.createQueryBuilder('n')
      .where('n.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('n.status = :status', { status: query.status });
    if (query.node_type) qb.andWhere('n.node_type = :type', { type: query.node_type });
    if (query.is_active !== undefined) {
      qb.andWhere('n.is_active = :isActive', { isActive: query.is_active });
    }
    if (query.search) {
      qb.andWhere('(n.name ILIKE :search OR n.node_id ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('n.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { nodes: items, total };
  }

  async getNodeSummary(orgId: string): Promise<NodeSummary> {
    const nodes = await this.nodeRepo.find({
      where: { organization_id: orgId, is_active: true },
    });

    const byStatus: Record<NodeStatus, number> = {
      active: 0,
      inactive: 0,
      offline: 0,
      suspended: 0,
      blacklisted: 0,
    };

    let activeCount = 0;
    let offlineCount = 0;

    for (const n of nodes) {
      byStatus[n.status] = (byStatus[n.status] || 0) + 1;
      if (n.status === NodeStatus.ACTIVE) activeCount++;
      if (n.status === NodeStatus.OFFLINE) offlineCount++;
    }

    return {
      total_nodes: nodes.length,
      by_status: byStatus,
      active_nodes: activeCount,
      offline_nodes: offlineCount,
    };
  }

  // ============================================================
  // Aggregation Jobs
  // ============================================================

  async createAggregationJob(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<AggregationJob> {
    const round = await this.roundRepo.findOne({
      where: { id: dto.round_id, organization_id: orgId },
    });
    if (!round) throw new NotFoundException('Training round not found');

    const job = this.aggregationRepo.create({
      organization_id: orgId,
      round_id: dto.round_id,
      round_number: round.roundNumber,
      model_id: dto.model_id || null,
      model_name: dto.model_name || null,
      algorithm: dto.algorithm,
      status: AggregationStatus.PENDING,
      updates_collected: 0,
      updates_required: dto.updates_required || 0,
      aggregation_config: dto.aggregation_config || {},
      byzantine_detection: {},
      metadata: dto.metadata || {},
      created_by: actorId || '',
    } as any);

    const saved: AggregationJob = await this.aggregationRepo.save(job);
    await this.log(orgId, actorId, 'fl.aggregation.created', 'fl_aggregation_job', saved.id, {
      round_id: dto.round_id,
      algorithm: dto.algorithm,
    });
    await this.emit(orgId, 'fl.aggregation.created', {
      job_id: saved.id,
      round_id: dto.round_id,
      status: saved.status,
    });
    return saved;
  }

  async listAggregationJobs(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: AggregationStatus;
      round_id?: string;
      model_id?: string;
      search?: string;
    },
  ): Promise<{ jobs: AggregationJob[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.aggregationRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.round_id) qb.andWhere('a.round_id = :roundId', { roundId: query.round_id });
    if (query.model_id) qb.andWhere('a.model_id = :modelId', { modelId: query.model_id });
    if (query.search) {
      qb.andWhere('(a.model_name ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { jobs: items, total };
  }

  async getAggregationSummary(orgId: string): Promise<AggregationSummary> {
    const jobs = await this.aggregationRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<AggregationStatus, number> = {
      pending: 0,
      in_progress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };

    let pendingCount = 0;
    let completedCount = 0;

    for (const j of jobs) {
      byStatus[j.status] = (byStatus[j.status] || 0) + 1;
      if (j.status === AggregationStatus.PENDING) pendingCount++;
      if (j.status === AggregationStatus.COMPLETED) completedCount++;
    }

    return {
      total_jobs: jobs.length,
      by_status: byStatus,
      pending_jobs: pendingCount,
      completed_jobs: completedCount,
    };
  }
}
