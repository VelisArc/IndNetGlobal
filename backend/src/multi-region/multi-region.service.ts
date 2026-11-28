import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { Region, RegionStatus, RegionRole, CloudProvider } from './entities/region.entity';
import { RegionConfiguration, ConfigScope, ConfigType } from './entities/region-configuration.entity';
import { DataPartition, PartitionStrategy, PartitionStatus, ConsistencyLevel } from './entities/data-partition.entity';
import { ReplicationRule, ReplicationMode, ReplicationStatus, ConflictResolution, ReplicationTrigger } from './entities/replication-rule.entity';
import { FailoverPolicy, FailoverType, FailoverTrigger, FailoverState } from './entities/failover-policy.entity';
import { FailoverEvent, FailoverEventType, FailoverTrigger as FailoverEventTrigger, FailoverEventStatus } from './entities/failover-event.entity';
import { LatencyMetrics, LatencyMetricType, MetricAggregation } from './entities/latency-metrics.entity';
import { CrossRegionQuery, CrossRegionQueryStatus, CrossRegionQueryType, ExecutionStrategy } from './entities/cross-region-query.entity';
import { RegionSyncStatus, SyncStatus, SyncDirection, ConflictStatus } from './entities/region-sync-status.entity';
import { DataReplicationService } from './data-replication.service';
import { LatencyRouterService } from './latency-router.service';
import { RegionHealthService } from './region-health.service';

@Injectable()
export class MultiRegionService implements OnModuleInit {
  private readonly logger = new Logger(MultiRegionService.name);

  constructor(
    @InjectRepository(Region)
    private readonly regionRepository: Repository<Region>,
    @InjectRepository(RegionConfiguration)
    private readonly configRepository: Repository<RegionConfiguration>,
    @InjectRepository(DataPartition)
    private readonly partitionRepository: Repository<DataPartition>,
    @InjectRepository(ReplicationRule)
    private readonly replicationRepository: Repository<ReplicationRule>,
    @InjectRepository(FailoverPolicy)
    private readonly failoverPolicyRepository: Repository<FailoverPolicy>,
    @InjectRepository(FailoverEvent)
    private readonly failoverEventRepository: Repository<FailoverEvent>,
    @InjectRepository(LatencyMetrics)
    private readonly latencyRepository: Repository<LatencyMetrics>,
    @InjectRepository(CrossRegionQuery)
    private readonly crossRegionQueryRepository: Repository<CrossRegionQuery>,
    @InjectRepository(RegionSyncStatus)
    private readonly syncStatusRepository: Repository<RegionSyncStatus>,
    private readonly dataReplication: DataReplicationService,
    private readonly latencyRouter: LatencyRouterService,
    private readonly regionHealth: RegionHealthService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    this.logger.log('Multi-Region Service initialized');
  }

  // ============ REGION MANAGEMENT ============

  async createRegion(data: {
    organizationId: string;
    code: string;
    name: string;
    description?: string;
    cloudProvider: CloudProvider;
    cloudRegion: string;
    availabilityZone?: string;
    role?: RegionRole;
    latitude?: number;
    longitude?: number;
    timezone?: string;
    compliance?: any;
    dataResidency?: any;
    networkConfig?: any;
    capacity?: any;
    costConfig?: any;
    drConfig?: any;
  }): Promise<Region> {
    const region = this.regionRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      code: data.code.toLowerCase(),
      name: data.name,
      description: data.description,
      cloudProvider: data.cloudProvider,
      cloudRegion: data.cloudRegion,
      availabilityZone: data.availabilityZone,
      role: data.role || RegionRole.SECONDARY,
      latitude: data.latitude?.toString(),
      longitude: data.longitude?.toString(),
      timezone: data.timezone,
      compliance: data.compliance,
      dataResidency: data.dataResidency,
      networkConfig: data.networkConfig,
      capacity: data.capacity,
      costConfig: data.costConfig,
      drConfig: data.drConfig,
      status: RegionStatus.ACTIVE,
    });

    const saved = await this.regionRepository.save(region);
    this.eventEmitter.emit('region.created', { regionId: saved.id });
    return saved;
  }

  async getRegion(id: string): Promise<Region | null> {
    return this.regionRepository.findOne({ where: { id } });
  }

  async getRegionByCode(code: string): Promise<Region | null> {
    return this.regionRepository.findOne({ where: { code: code.toLowerCase() } });
  }

  async listRegions(organizationId: string, filters?: {
    status?: string;
    role?: RegionRole;
    cloudProvider?: CloudProvider;
    limit?: number;
    offset?: number;
  }): Promise<Region[]> {
    const query = this.regionRepository.createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId });

    if (filters?.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters?.role) query.andWhere('r.role = :role', { role: filters.role });
    if (filters?.cloudProvider) query.andWhere('r.cloudProvider = :cloudProvider', { cloudProvider: filters.cloudProvider });

    query.orderBy('r.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  async updateRegionStatus(id: string, status: RegionStatus): Promise<Region> {
    await this.regionRepository.update(id, { status });
    return this.getRegion(id)!;
  }

  async updateRegionRole(id: string, role: RegionRole): Promise<Region> {
    await this.regionRepository.update(id, { role });
    return this.getRegion(id)!;
  }

  // ============ REGION CONFIGURATION ============

  async setConfiguration(data: {
    organizationId: string;
    regionId: string;
    scope: 'global' | 'region' | 'service' | 'feature';
    type: string;
    key: string;
    value: any;
    description?: string;
    conditions?: any[];
    rollout?: any;
    createdBy: string;
  }): Promise<any> {
    const config = this.configRepository.create({
      id: randomUUID(),
      regionId: data.regionId,
      scope: data.scope as ConfigScope,
      type: data.type as ConfigType,
      key: data.key,
      value: data.value,
      description: data.description,
      conditions: data.conditions,
      rollout: data.rollout,
      createdBy: data.createdBy,
    });

    return this.configRepository.save(config);
  }

  async getConfiguration(regionId: string, scope: string, key: string): Promise<any> {
    return this.configRepository.findOne({
      where: { regionId, scope: scope as ConfigScope, key, enabled: true },
    });
  }

  async getConfigurations(regionId: string, scope?: string): Promise<any[]> {
    const query = this.configRepository.createQueryBuilder('c')
      .where('c.regionId = :regionId', { regionId })
      .andWhere('c.enabled = :enabled', { enabled: true });

    if (scope) query.andWhere('c.scope = :scope', { scope });

    return query.getMany();
  }

  // ============ DATA PARTITIONS ============

  async createDataPartition(data: {
    organizationId: string;
    regionId: string;
    entityType: string;
    partitionKey: string;
    strategy: 'geographic' | 'hash' | 'range' | 'list' | 'composite' | 'custom';
    consistencyLevel?: 'strong' | 'eventual' | 'session' | 'bounded_staleness';
    boundaries?: any;
    replicaRegions?: string[];
    createdBy: string;
  }): Promise<any> {
    const partition = this.partitionRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      regionId: data.regionId,
      entityType: data.entityType,
      partitionKey: data.partitionKey,
      strategy: data.strategy as PartitionStrategy,
      consistencyLevel: (data.consistencyLevel || 'eventual') as ConsistencyLevel,
      boundaries: data.boundaries,
      replicaRegions: data.replicaRegions?.map((regionId) => ({
        regionId,
        role: 'secondary' as const,
        replicationLagThreshold: 30,
        readOnly: true,
        priority: 1,
      })),
      createdBy: data.createdBy,
    });

    return this.partitionRepository.save(partition);
  }

  async getDataPartition(id: string): Promise<any> {
    return this.partitionRepository.findOne({ where: { id } });
  }

  async listDataPartitions(organizationId: string, filters?: {
    regionId?: string;
    entityType?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    const query = this.partitionRepository.createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId });

    if (filters?.regionId) query.andWhere('p.regionId = :regionId', { regionId: filters.regionId });
    if (filters?.entityType) query.andWhere('p.entityType = :entityType', { entityType: filters.entityType });
    if (filters?.status) query.andWhere('p.status = :status', { status: filters.status });

    query.orderBy('p.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // ============ REPLICATION ============

  async createReplicationRule(data: {
    organizationId: string;
    sourceRegionId: string;
    targetRegionId: string;
    entityType: string;
    mode: 'synchronous' | 'asynchronous' | 'semi_synchronous' | 'eventual';
    conflictResolution?: 'last_write_wins' | 'first_write_wins' | 'source_wins' | 'target_wins' | 'merge' | 'custom' | 'manual';
    filter?: any;
    transform?: any;
    maxLagSeconds?: number;
    schedule?: string;
    createdBy: string;
  }): Promise<any> {
    const rule = this.replicationRepository.create({
      id: randomUUID(),
      sourceRegionId: data.sourceRegionId,
      targetRegionId: data.targetRegionId,
      entityType: data.entityType,
      mode: data.mode as ReplicationMode,
      conflictResolution: (data.conflictResolution || 'last_write_wins') as ConflictResolution,
      trigger: data.schedule ? ReplicationTrigger.SCHEDULED : ReplicationTrigger.IMMEDIATE,
      schedule: data.schedule,
      filter: data.filter,
      transform: data.transform,
      maxLagSeconds: data.maxLagSeconds,
      status: ReplicationStatus.ACTIVE,
      metadata: { createdBy: data.createdBy },
    });

    return this.replicationRepository.save(rule);
  }

  async getReplicationRule(id: string): Promise<any> {
    return this.replicationRepository.findOne({ where: { id } });
  }

  async listReplicationRules(organizationId: string, filters?: {
    sourceRegionId?: string;
    targetRegionId?: string;
    entityType?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    const query = this.replicationRepository.createQueryBuilder('r')
      .where('r.sourceRegionId IN (SELECT id FROM regions WHERE organizationId = :organizationId)', { organizationId });

    if (filters?.sourceRegionId) query.andWhere('r.sourceRegionId = :sourceRegionId', { sourceRegionId: filters.sourceRegionId });
    if (filters?.targetRegionId) query.andWhere('r.targetRegionId = :targetRegionId', { targetRegionId: filters.targetRegionId });
    if (filters?.entityType) query.andWhere('r.entityType = :entityType', { entityType: filters.entityType });
    if (filters?.status) query.andWhere('r.status = :status', { status: filters.status });

    query.orderBy('r.createdAt', 'DESC');
    if (filters?.limit) query.limit(filters.limit);
    if (filters?.offset) query.offset(filters.offset);

    return query.getMany();
  }

  // ============ FAILOVER ============

  async createFailoverPolicy(data: {
    organizationId: string;
    sourceRegionId: string;
    targetRegionId: string;
    type?: 'automatic' | 'manual' | 'supervised' | 'planned';
    trigger?: 'health_check_failure' | 'latency_threshold' | 'error_rate_threshold' | 'capacity_exhausted' | 'network_partition' | 'data_center_outage' | 'maintenance_window' | 'manual' | 'scheduled' | 'custom';
    triggerConfig?: any;
    healthChecks?: any[];
    failoverSteps?: any[];
    notifications?: any;
    createdBy: string;
  }): Promise<any> {
    const policy = this.failoverPolicyRepository.create({
      id: randomUUID(),
      sourceRegionId: data.sourceRegionId,
      targetRegionId: data.targetRegionId,
      type: (data.type || 'automatic') as FailoverType,
      enabled: true,
      trigger: (data.trigger || 'health_check_failure') as FailoverTrigger,
      triggerConfig: data.triggerConfig,
      healthChecks: data.healthChecks,
      failoverSteps: data.failoverSteps,
      notifications: data.notifications,
      metadata: { createdBy: data.createdBy },
    });

    return this.failoverPolicyRepository.save(policy);
  }

  async getFailoverPolicy(id: string): Promise<FailoverPolicy | null> {
    return this.failoverPolicyRepository.findOne({ where: { id }, relations: ['sourceRegion', 'targetRegion'] });
  }

  async executeFailover(data: {
    policyId: string;
    type: 'automatic' | 'manual' | 'planned' | 'emergency' | 'test' | 'drill';
    trigger: 'health_check_failure' | 'latency_threshold' | 'error_rate_threshold' | 'capacity_exhausted' | 'network_partition' | 'data_center_outage' | 'maintenance_window' | 'manual' | 'scheduled' | 'custom';
    triggerDetails?: any;
    triggeredBy: string;
    approvedBy?: string;
  }): Promise<any> {
    const policy = await this.getFailoverPolicy(data.policyId);
    if (!policy) throw new Error('Failover policy not found');

    if (!policy.enabled) throw new Error('Failover policy is disabled');

    const event = this.failoverEventRepository.create({
      id: randomUUID(),
      policyId: data.policyId,
      sourceRegionId: policy.sourceRegionId,
      targetRegionId: policy.targetRegionId,
      type: data.type as FailoverEventType,
      trigger: data.trigger as FailoverEventTrigger,
      status: FailoverEventStatus.TRIGGERED,
      triggerDetails: data.triggerDetails,
      triggeredBy: data.triggeredBy,
      approvedBy: data.approvedBy,
      approvedAt: data.approvedBy ? new Date() : undefined,
      startedAt: new Date(),
    });

    const saved = await this.failoverEventRepository.save(event);

    // Execute failover asynchronously
    this.executeFailoverAsync(saved.id);

    this.eventEmitter.emit('failover.triggered', { eventId: saved.id });
    return saved;
  }

  private async executeFailoverAsync(eventId: string): Promise<void> {
    const event = await this.failoverEventRepository.findOne({ where: { id: eventId } });
    if (!event) return;

    event.status = FailoverEventStatus.IN_PROGRESS;
    event.startedAt = new Date();
    await this.failoverEventRepository.save(event);

    try {
      // Execute failover steps
      const steps = event.policy?.failoverSteps || [];
      const executedSteps = [];

      for (const step of steps) {
        const stepResult = await this.executeFailoverStep(event.id, step);
        executedSteps.push(stepResult);

        if (stepResult.status === 'failed' && !step.rollbackOnFailure) {
          throw new Error(`Failover step ${step.name} failed: ${stepResult.error}`);
        }
      }

      event.status = FailoverEventStatus.COMPLETED;
      event.completedAt = new Date();
      event.durationMs = (event.completedAt.getTime() - event.createdAt.getTime()).toString();
      event.executedSteps = executedSteps;
      await this.failoverEventRepository.save(event);

      this.eventEmitter.emit('failover.completed', { eventId: event.id });
    } catch (error) {
      event.status = FailoverEventStatus.FAILED;
      event.errors = [{
        code: 'FAILOVER_FAILED',
        message: error instanceof Error ? error.message : String(error),
        timestamp: new Date(),
        severity: 'critical',
        recoverable: Boolean(event.policy?.rollbackConfig?.enabled),
        retryAttempted: false,
        retryCount: 0,
        context: { eventId: event.id },
      }];
      await this.failoverEventRepository.save(event);

      // Attempt rollback if configured
      if (event.policy?.rollbackConfig?.enabled) {
        await this.rollbackFailover(event.id);
      }

      this.eventEmitter.emit('failover.failed', { eventId: event.id, error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async executeFailoverStep(eventId: string, step: any): Promise<any> {
    const startTime = Date.now();
    let attempts = 0;

    while (attempts < (step.retryPolicy?.maxAttempts || 3)) {
      attempts++;
      try {
        // Execute step based on type
        // This would call actual implementation for each step type
        await this.executeStepAction(step);

        return {
          stepId: step.id,
          stepName: step.name,
          status: 'completed',
          startedAt: new Date(Date.now() - (Date.now() - startTime)),
          completedAt: new Date(),
          durationMs: Date.now() - startTime,
          attempts,
          rolledBack: false,
        };
      } catch (error) {
        if (attempts >= (step.retryPolicy?.maxAttempts || 3)) {
          throw error;
        }
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, step.retryPolicy?.backoffMs || 1000 * Math.pow(2, attempts)));
      }
    }

    throw new Error('Max retries exceeded');
  }

  private async executeStepAction(step: any): Promise<void> {
    // Implementation would call actual services for each step type
    switch (step.type) {
      case 'dns_update':
        // Update DNS records
        break;
      case 'traffic_shift':
        // Shift traffic to target region
        break;
      case 'service_start':
        // Start services in target region
        break;
      case 'data_sync':
        // Synchronize data
        break;
      // ... other step types
    }
  }

  async rollbackFailover(eventId: string): Promise<void> {
    const event = await this.failoverEventRepository.findOne({ where: { id: eventId } });
    if (!event) return;

    event.status = FailoverEventStatus.ROLLING_BACK;
    await this.failoverEventRepository.save(event);

    try {
      const rollbackSteps = event.policy?.rollbackSteps || [];
      const rolledBackSteps: Array<{ stepId: string; stepName: string; rolledBackAt: Date; success: boolean }> = [];

      for (const step of [...rollbackSteps].reverse()) {
        // Execute rollback step
        await this.executeRollbackStep(step);
        rolledBackSteps.push({ stepId: step.id || step.name, stepName: step.name, rolledBackAt: new Date(), success: true });
      }

      event.status = FailoverEventStatus.ROLLED_BACK;
      event.rollbackDetails = {
        rollbackTriggered: true,
        rollbackReason: 'Automatic rollback after failure',
        rollbackTriggeredBy: 'system',
        rollbackTriggeredAt: new Date(),
        rollbackCompletedAt: new Date(),
        rollbackSteps: rolledBackSteps,
        rollbackSuccess: true,
      };
    } catch (error) {
      event.rollbackDetails = {
        ...event.rollbackDetails,
        rollbackSuccess: false,
        rollbackErrors: [error.message],
      };
    }

    await this.failoverEventRepository.save(event);
  }

  private async executeRollbackStep(step: any): Promise<void> {
    // Execute rollback step
  }

  // ============ LATENCY ROUTING ============

  async recordLatency(data: {
    sourceRegionId: string;
    targetRegionId: string;
    metricType: string;
    valueMs: number;
    aggregation?: string;
    serviceName?: string;
    endpoint?: string;
    protocol?: string;
    tags?: Record<string, string>;
  }): Promise<void> {
    const metric = this.latencyRepository.create({
      id: randomUUID(),
      sourceRegionId: data.sourceRegionId,
      targetRegionId: data.targetRegionId,
      metricType: data.metricType as LatencyMetricType,
      aggregation: (data.aggregation || 'avg') as MetricAggregation,
      valueMs: data.valueMs.toString(),
      serviceName: data.serviceName,
      endpoint: data.endpoint,
      protocol: data.protocol,
      tags: data.tags,
      timestamp: new Date(),
    });

    await this.latencyRepository.save(metric);
  }

  async getOptimalRegion(sourceRegionId: string, targetRegions: string[], metricType?: string): Promise<string> {
    return this.latencyRouter.getOptimalRegion(sourceRegionId, targetRegions, metricType);
  }

  async getLatencyMetrics(sourceRegionId: string, targetRegionId: string, from: Date, to: Date): Promise<any[]> {
    return this.latencyRepository.find({
      where: {
        sourceRegionId,
        targetRegionId,
        timestamp: Between(from, to),
      },
      order: { timestamp: 'ASC' },
    });
  }

  // ============ CROSS-REGION QUERIES ============

  async executeCrossRegionQuery(data: {
    organizationId: string;
    query: string;
    parameters?: Record<string, any>;
    type?: 'select' | 'insert' | 'update' | 'delete' | 'aggregate' | 'join' | 'union' | 'custom';
    strategy?: 'local_first' | 'remote_first' | 'parallel' | 'adaptive' | 'coordinated';
    submittedBy: string;
  }): Promise<any> {
    const query = this.crossRegionQueryRepository.create({
      id: randomUUID(),
      organizationId: data.organizationId,
      queryId: randomUUID(),
      type: (data.type || 'select') as CrossRegionQueryType,
      query: data.query,
      parameters: data.parameters,
      strategy: (data.strategy || 'adaptive') as ExecutionStrategy,
      status: CrossRegionQueryStatus.PENDING,
      submittedBy: data.submittedBy,
      submittedAt: new Date(),
    });

    const saved = await this.crossRegionQueryRepository.save(query);

    // Execute asynchronously
    this.executeQueryAsync(saved.id);

    return saved;
  }

  private async executeQueryAsync(queryId: string): Promise<void> {
    const query = await this.crossRegionQueryRepository.findOne({ where: { id: queryId } });
    if (!query) return;

    query.status = CrossRegionQueryStatus.EXECUTING;
    query.startedAt = new Date();
    await this.crossRegionQueryRepository.save(query);

    try {
      // Execute cross-region query
      // This would use the cross-region query executor
      const result = await this.executeCrossRegionQueryImpl(query);

      query.status = CrossRegionQueryStatus.COMPLETED;
      query.completedAt = new Date();
      query.durationMs = (query.completedAt.getTime() - query.startedAt.getTime()).toString();
      query.result = result;
      await this.crossRegionQueryRepository.save(query);

      this.eventEmitter.emit('cross_region_query.completed', { queryId: query.id });
    } catch (error) {
      query.status = CrossRegionQueryStatus.FAILED;
      const message = error instanceof Error ? error.message : String(error);
      query.error = {
        code: 'QUERY_FAILED',
        message,
        severity: 'high',
        recoverable: false,
        retryable: false,
        suggestedAction: 'Review the query and region connectivity, then submit it again.',
      };
      query.completedAt = new Date();
      await this.crossRegionQueryRepository.save(query);

      this.eventEmitter.emit('cross_region_query.failed', { queryId: query.id, error: error.message });
    }
  }

  private async executeCrossRegionQueryImpl(query: any): Promise<any> {
    // Implementation would use the cross-region query executor
    return { rows: 0, data: [] };
  }

  // ============ SYNC STATUS ============

  async getSyncStatus(sourceRegionId: string, targetRegionId: string, partitionId?: string): Promise<any> {
    return this.syncStatusRepository.findOne({
      where: {
        sourceRegionId,
        targetRegionId,
        partitionId,
      },
    });
  }

  async getAllSyncStatuses(organizationId: string): Promise<any[]> {
    return this.syncStatusRepository
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.sourceRegion', 'source')
      .leftJoinAndSelect('s.targetRegion', 'target')
      .where('source.organizationId = :organizationId', { organizationId })
      .getMany();
  }

  // ============ HEALTH & MONITORING ============

  async getSystemHealth(organizationId?: string): Promise<{
    regions: number;
    activeRegions: number;
    degradedRegions: number;
    offlineRegions: number;
    totalPartitions: number;
    activeReplications: number;
    laggingReplications: number;
    activeFailoverPolicies: number;
    recentFailovers: number;
    avgLatencyMs: number;
    crossRegionQueries: number;
    syncIssues: number;
  }> {
    const regionIds = organizationId
      ? (await this.regionRepository.find({ where: { organizationId }, select: ['id'] })).map((region) => region.id)
      : undefined;
    const scopeRegions = regionIds ? { sourceRegionId: In(regionIds) } : {};
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      regions,
      activeRegions,
      degradedRegions,
      offlineRegions,
      totalPartitions,
      activeReplications,
      laggingReplications,
      activeFailoverPolicies,
      recentFailovers,
      avgLatency,
      crossRegionQueries,
      syncIssues,
    ] = await Promise.all([
      this.regionRepository.count({ where: organizationId ? { organizationId } : {} }),
      this.regionRepository.count({ where: organizationId ? { organizationId, status: RegionStatus.ACTIVE } : { status: RegionStatus.ACTIVE } }),
      this.regionRepository.count({ where: organizationId ? { organizationId, status: RegionStatus.DEGRADED } : { status: RegionStatus.DEGRADED } }),
      this.regionRepository.count({ where: organizationId ? { organizationId, status: RegionStatus.OFFLINE } : { status: RegionStatus.OFFLINE } }),
      this.partitionRepository.count({ where: organizationId ? { organizationId, status: PartitionStatus.ACTIVE } : { status: PartitionStatus.ACTIVE } }),
      this.replicationRepository.count({ where: regionIds ? { ...scopeRegions, status: ReplicationStatus.ACTIVE } : { status: ReplicationStatus.ACTIVE } }),
      this.replicationRepository.count({ where: regionIds ? { ...scopeRegions, status: ReplicationStatus.LAGGING } : { status: ReplicationStatus.LAGGING } }),
      this.failoverPolicyRepository.count({ where: regionIds ? { ...scopeRegions, enabled: true } : { enabled: true } }),
      this.failoverEventRepository.count({
        where: {
          ...(regionIds ? scopeRegions : {}),
          createdAt: MoreThan(cutoff),
        },
      }),
      this.latencyRepository
        .createQueryBuilder('l')
        .select('AVG(CAST(l.valueMs AS FLOAT))', 'avg')
        .andWhere(regionIds ? 'l.sourceRegionId IN (:...regionIds)' : '1 = 1', regionIds ? { regionIds } : {})
        .getRawOne(),
      this.crossRegionQueryRepository.count({ where: organizationId ? { organizationId, createdAt: MoreThan(cutoff) } : { createdAt: MoreThan(cutoff) } }),
      this.syncStatusRepository.count({
        where: {
          ...(regionIds ? scopeRegions : {}),
          status: Not(SyncStatus.SYNCED),
        },
      }),
    ]);

    return {
      regions,
      activeRegions,
      degradedRegions,
      offlineRegions,
      totalPartitions,
      activeReplications,
      laggingReplications,
      activeFailoverPolicies,
      recentFailovers,
      avgLatencyMs: avgLatency?.avg || 0,
      crossRegionQueries,
      syncIssues,
    };
  }

  // ============ SCHEDULED TASKS ============

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkRegionHealth() {
    const regions = await this.regionRepository.find({ where: { status: In([RegionStatus.ACTIVE, RegionStatus.DEGRADED]) } });

    for (const region of regions) {
      await this.regionHealth.checkRegionHealth(region.id);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkReplicationLag() {
    const rules = await this.replicationRepository.find({ where: { status: ReplicationStatus.ACTIVE } });

    for (const rule of rules) {
      await this.dataReplication.checkLag(rule.id);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldMetrics() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.latencyRepository.delete({ createdAt: LessThan(thirtyDaysAgo) });
    await this.failoverEventRepository.delete({
      createdAt: LessThan(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)),
      status: In(['completed', 'rolled_back', 'cancelled']),
    });
  }
}
