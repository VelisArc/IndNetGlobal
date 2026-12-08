import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  FederationGatewayEntity,
  GatewayStatus,
  GatewayType,
  SubgraphEntity,
  FederationPolicyEntity,
  GatewayMetricsEntity,
} from '../entities/federation-gateway.entity';

import {
  CreateGatewayDto,
  UpdateGatewayDto,
  GatewayQueryDto,
  CreateSubgraphDto,
  UpdateSubgraphDto,
  CreatePolicyDto,
  UpdatePolicyDto,
  CompositionRequestDto,
  CompositionResultDto,
  QueryExecutionDto,
  QueryExecutionResultDto,
} from '../dto/federation-gateway.dto';

@Injectable()
export class FederationGatewayService {
  private readonly logger = new Logger(FederationGatewayService.name);

  constructor(
    @InjectRepository(FederationGatewayEntity)
    private readonly gatewayRepository: Repository<FederationGatewayEntity>,
    @InjectRepository(SubgraphEntity)
    private readonly subgraphRepository: Repository<SubgraphEntity>,
    @InjectRepository(FederationPolicyEntity)
    private readonly policyRepository: Repository<FederationPolicyEntity>,
    @InjectRepository(GatewayMetricsEntity)
    private readonly metricsRepository: Repository<GatewayMetricsEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== GATEWAY CRUD ====================

  async createGateway(dto: CreateGatewayDto): Promise<FederationGatewayEntity> {
    const existing = await this.gatewayRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Gateway with name '${dto.name}' already exists`);
    }

    const gateway = this.gatewayRepository.create({
      ...dto,
      configuration: dto.configuration || {},
      metadata: dto.metadata || {},
      healthCheck: dto.healthCheck || { enabled: true },
      version: 1,
    });

    const saved = await this.gatewayRepository.save(gateway);

    this.eventEmitter.emit('gateway.created', {
      gatewayId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    this.logger.log(`Created GraphQL federation gateway: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getGateway(id: string): Promise<FederationGatewayEntity> {
    const gateway = await this.gatewayRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['subgraphs', 'policies', 'metrics'],
    });

    if (!gateway) {
      throw new NotFoundException(`Gateway with id '${id}' not found`);
    }

    return gateway;
  }

  async listGateways(query: GatewayQueryDto): Promise<{ items: FederationGatewayEntity[]; total: number }> {
    const qb = this.gatewayRepository.createQueryBuilder('g')
      .where('g.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere('(g.name ILIKE :search OR g.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('g.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('g.type = :type', { type: query.type });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('g.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateGateway(id: string, dto: UpdateGatewayDto): Promise<FederationGatewayEntity> {
    const gateway = await this.getGateway(id);

    Object.assign(gateway, dto);

    if (dto.configuration) {
      gateway.configuration = { ...gateway.configuration, ...dto.configuration };
    }

    if (dto.metadata) {
      gateway.metadata = { ...gateway.metadata, ...dto.metadata };
    }

    if (dto.healthCheck) {
      gateway.healthCheck = { ...gateway.healthCheck, ...dto.healthCheck };
    }

    gateway.version += 1;

    const saved = await this.gatewayRepository.save(gateway);

    this.eventEmitter.emit('gateway.updated', {
      gatewayId: saved.id,
      version: saved.version,
      changes: dto,
    });

    this.logger.log(`Updated gateway: ${saved.name} (${saved.id}) to version ${saved.version}`);
    return saved;
  }

  async deleteGateway(id: string, hardDelete = false): Promise<void> {
    const gateway = await this.getGateway(id);

    if (hardDelete) {
      await this.gatewayRepository.remove(gateway);
    } else {
      gateway.deletedAt = new Date();
      gateway.status = GatewayStatus.INACTIVE;
      await this.gatewayRepository.save(gateway);
    }

    this.eventEmitter.emit('gateway.deleted', {
      gatewayId: id,
      hardDelete,
    });

    this.logger.log(`Deleted gateway: ${gateway.name} (${id})`);
  }

  // ==================== SUBGRAPH MANAGEMENT ====================

  async createSubgraph(dto: CreateSubgraphDto): Promise<SubgraphEntity> {
    const gateway = await this.getGateway(dto.gatewayId);

    const existing = await this.subgraphRepository.findOne({
      where: { gatewayId: dto.gatewayId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Subgraph with name '${dto.name}' already exists in this gateway`);
    }

    // Validate schema SDL
    const validationResult = await this.validateSchema(dto.schemaSdl);
    if (!validationResult.valid) {
      throw new BadRequestException(`Invalid schema SDL: ${validationResult.errors.join(', ')}`);
    }

    const schemaHash = this.computeSchemaHash(dto.schemaSdl);

    const subgraph = this.subgraphRepository.create({
      ...dto,
      gatewayId: dto.gatewayId,
      schemaHash,
      configuration: dto.configuration || {},
      metadata: dto.metadata || {},
      status: 'active',
    });

    const saved = await this.subgraphRepository.save(subgraph);

    this.eventEmitter.emit('subgraph.created', {
      subgraphId: saved.id,
      gatewayId: saved.gatewayId,
      name: saved.name,
    });

    this.logger.log(`Created subgraph: ${saved.name} (${saved.id}) in gateway ${gateway.name}`);

    // Trigger composition if gateway is active
    if (gateway.status === GatewayStatus.ACTIVE) {
      await this.composeGateway(gateway.id);
    }

    return saved;
  }

  async getSubgraph(id: string): Promise<SubgraphEntity> {
    const subgraph = await this.subgraphRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['gateway'],
    });

    if (!subgraph) {
      throw new NotFoundException(`Subgraph with id '${id}' not found`);
    }

    return subgraph;
  }

  async listSubgraphs(gatewayId: string, filters?: {
    status?: string;
  }): Promise<SubgraphEntity[]> {
    const qb = this.subgraphRepository.createQueryBuilder('s')
      .where('s.gatewayId = :gatewayId', { gatewayId })
      .andWhere('s.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }

    return qb.orderBy('s.createdAt', 'DESC').getMany();
  }

  async updateSubgraph(id: string, dto: UpdateSubgraphDto): Promise<SubgraphEntity> {
    const subgraph = await this.getSubgraph(id);

    // If schema is being updated, validate it
    if (dto.schemaSdl && dto.schemaSdl !== subgraph.schemaSdl) {
      const validationResult = await this.validateSchema(dto.schemaSdl);
      if (!validationResult.valid) {
        throw new BadRequestException(`Invalid schema SDL: ${validationResult.errors.join(', ')}`);
      }
      subgraph.schemaHash = this.computeSchemaHash(dto.schemaSdl);
      subgraph.lastSchemaUpdateAt = new Date();
    }

    Object.assign(subgraph, dto);

    if (dto.configuration) {
      subgraph.configuration = { ...subgraph.configuration, ...dto.configuration };
    }

    if (dto.metadata) {
      subgraph.metadata = { ...subgraph.metadata, ...dto.metadata };
    }

    const saved = await this.subgraphRepository.save(subgraph);

    this.eventEmitter.emit('subgraph.updated', {
      subgraphId: saved.id,
      gatewayId: saved.gatewayId,
      changes: dto,
    });

    this.logger.log(`Updated subgraph: ${saved.name} (${saved.id})`);

    // Trigger composition if gateway is active
    const gateway = await this.getGateway(saved.gatewayId);
    if (gateway.status === GatewayStatus.ACTIVE) {
      await this.composeGateway(gateway.id);
    }

    return saved;
  }

  async deleteSubgraph(id: string, hardDelete = false): Promise<void> {
    const subgraph = await this.getSubgraph(id);
    const gatewayId = subgraph.gatewayId;

    if (hardDelete) {
      await this.subgraphRepository.remove(subgraph);
    } else {
      subgraph.deletedAt = new Date();
      subgraph.status = 'inactive';
      await this.subgraphRepository.save(subgraph);
    }

    this.eventEmitter.emit('subgraph.deleted', {
      subgraphId: id,
      gatewayId,
      hardDelete,
    });

    this.logger.log(`Deleted subgraph: ${subgraph.name} (${id})`);

    // Trigger composition if gateway is active
    const gateway = await this.getGateway(gatewayId);
    if (gateway.status === GatewayStatus.ACTIVE) {
      await this.composeGateway(gatewayId);
    }
  }

  async checkSubgraphHealth(subgraphId: string): Promise<SubgraphEntity> {
    const subgraph = await this.getSubgraph(subgraphId);

    const startTime = Date.now();
    let healthy = false;
    let error: string | null = null;
    let latencyMs: number | null = null;

    try {
      // Perform introspection query to check health
      const response = await fetch(subgraph.routingUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...subgraph.configuration?.headers,
        },
        body: JSON.stringify({
          query: '{ __schema { types { name } } }',
        }),
        signal: AbortSignal.timeout(subgraph.configuration?.timeoutMs || 30000),
      });

      latencyMs = Date.now() - startTime;

      if (response.ok) {
        const data = await response.json();
        healthy = !data.errors;
        if (data.errors) {
          error = data.errors.map((e: any) => e.message).join(', ');
        }
      } else {
        error = `HTTP ${response.status}: ${response.statusText}`;
      }
    } catch (err) {
      error = err.message;
    }

    subgraph.lastHealthCheckAt = new Date();
    subgraph.healthStatus = {
      healthy,
      latencyMs,
      errorRate: healthy ? 0 : 1,
      lastError: error,
      checkedAt: new Date(),
    };

    if (!healthy) {
      subgraph.status = 'degraded';
    } else if (subgraph.status === 'degraded') {
      subgraph.status = 'active';
    }

    await this.subgraphRepository.save(subgraph);

    this.eventEmitter.emit('subgraph.healthChecked', {
      subgraphId,
      healthy,
      latencyMs,
      error,
    });

    return subgraph;
  }

  // ==================== POLICY MANAGEMENT ====================

  async createPolicy(dto: CreatePolicyDto): Promise<FederationPolicyEntity> {
    const gateway = await this.getGateway(dto.gatewayId);

    const existing = await this.policyRepository.findOne({
      where: { gatewayId: dto.gatewayId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Policy with name '${dto.name}' already exists in this gateway`);
    }

    const policy = this.policyRepository.create({
      ...dto,
      gatewayId: dto.gatewayId,
      configuration: dto.configuration.configuration,
      matchConditions: dto.matchConditions || {},
      metadata: dto.metadata || {},
      enabled: dto.enabled ?? true,
      priority: dto.priority ?? 0,
    });

    const saved = await this.policyRepository.save(policy);

    this.eventEmitter.emit('policy.created', {
      policyId: saved.id,
      gatewayId: saved.gatewayId,
      name: saved.name,
      type: saved.type,
    });

    this.logger.log(`Created policy: ${saved.name} (${saved.id}) in gateway ${gateway.name}`);
    return saved;
  }

  async getPolicy(id: string): Promise<FederationPolicyEntity> {
    const policy = await this.policyRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['gateway'],
    });

    if (!policy) {
      throw new NotFoundException(`Policy with id '${id}' not found`);
    }

    return policy;
  }

  async listPolicies(gatewayId: string): Promise<FederationPolicyEntity[]> {
    return this.policyRepository.find({
      where: { gatewayId, deletedAt: IsNull() },
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
  }

  async updatePolicy(id: string, dto: UpdatePolicyDto): Promise<FederationPolicyEntity> {
    const policy = await this.getPolicy(id);

    Object.assign(policy, dto);

    if (dto.configuration) {
      policy.configuration = dto.configuration.configuration;
    }

    if (dto.matchConditions) {
      policy.matchConditions = dto.matchConditions;
    }

    if (dto.metadata) {
      policy.metadata = { ...policy.metadata, ...dto.metadata };
    }

    const saved = await this.policyRepository.save(policy);

    this.eventEmitter.emit('policy.updated', {
      policyId: saved.id,
      gatewayId: saved.gatewayId,
      changes: dto,
    });

    this.logger.log(`Updated policy: ${saved.name} (${saved.id})`);
    return saved;
  }

  async deletePolicy(id: string, hardDelete = false): Promise<void> {
    const policy = await this.getPolicy(id);

    if (hardDelete) {
      await this.policyRepository.remove(policy);
    } else {
      policy.deletedAt = new Date();
      await this.policyRepository.save(policy);
    }

    this.eventEmitter.emit('policy.deleted', {
      policyId: id,
      hardDelete,
    });

    this.logger.log(`Deleted policy: ${policy.name} (${id})`);
  }

  // ==================== COMPOSITION ====================

  async composeGateway(gatewayId: string, dto?: CompositionRequestDto): Promise<CompositionResultDto> {
    const gateway = await this.getGateway(gatewayId);

    this.logger.log(`Starting composition for gateway: ${gateway.name} (${gatewayId})`);

    gateway.status = GatewayStatus.MAINTENANCE;
    await this.gatewayRepository.save(gateway);

    const startTime = Date.now();

    try {
      const subgraphs = await this.listSubgraphs(gatewayId, { status: 'active' });

      if (subgraphs.length === 0) {
        throw new BadRequestException('No active subgraphs to compose');
      }

      // In production, this would use @apollo/gateway or similar to compose
      // For now, we'll create a simplified supergraph SDL
      const supergraphSdl = await this.performComposition(subgraphs);

      gateway.configuration = {
        ...gateway.configuration,
        supergraphSdl,
      };
      gateway.lastCompositionAt = new Date();
      gateway.status = GatewayStatus.ACTIVE;
      gateway.version += 1;

      await this.gatewayRepository.save(gateway);

      const result: CompositionResultDto = {
        success: true,
        supergraphSdl,
        compositionTimeMs: Date.now() - startTime,
      };

      this.eventEmitter.emit('gateway.composed', {
        gatewayId,
        subgraphCount: subgraphs.length,
        compositionTimeMs: result.compositionTimeMs,
      });

      this.logger.log(`Composition completed for gateway: ${gateway.name} in ${result.compositionTimeMs}ms`);
      return result;
    } catch (error) {
      gateway.status = GatewayStatus.DEGRADED;
      await this.gatewayRepository.save(gateway);

      const result: CompositionResultDto = {
        success: false,
        errors: [{ message: error.message }],
        compositionTimeMs: Date.now() - startTime,
      };

      this.eventEmitter.emit('gateway.compositionFailed', {
        gatewayId,
        error: error.message,
      });

      this.logger.error(`Composition failed for gateway: ${gateway.name}: ${error.message}`);
      return result;
    }
  }

  private async performComposition(subgraphs: SubgraphEntity[]): Promise<string> {
    // This is a simplified composition - in production, use @apollo/gateway or graphql-tools
    let supergraph = '# Supergraph composed from subgraphs\n\n';

    for (const subgraph of subgraphs) {
      supergraph += `# Subgraph: ${subgraph.name}\n`;
      supergraph += subgraph.schemaSdl;
      supergraph += '\n\n';
    }

    return supergraph;
  }

  async getSupergraphSdl(gatewayId: string): Promise<string> {
    const gateway = await this.getGateway(gatewayId);
    return gateway.configuration?.supergraphSdl || '';
  }

  // ==================== QUERY EXECUTION ====================

  async executeQuery(dto: QueryExecutionDto): Promise<QueryExecutionResultDto> {
    const gateway = await this.getGateway(dto.gatewayId);

    if (gateway.status !== GatewayStatus.ACTIVE) {
      throw new BadRequestException(`Gateway is not active (status: ${gateway.status})`);
    }

    const supergraphSdl = gateway.configuration?.supergraphSdl;
    if (!supergraphSdl) {
      throw new BadRequestException('Gateway has no composed supergraph. Run composition first.');
    }

    const startTime = Date.now();
    const traceId = this.generateTraceId();
    const spanId = this.generateSpanId();

    try {
      // Apply policies
      const policies = await this.listPolicies(gateway.id);
      const applicablePolicies = this.filterApplicablePolicies(policies, dto);

      // In production, execute against the actual gateway endpoint
      // For now, we'll simulate execution
      const result = await this.executeAgainstGateway(gateway, dto, applicablePolicies);

      const durationMs = Date.now() - startTime;

      // Record metrics
      await this.recordMetrics({
        gatewayId: gateway.id,
        operationName: dto.operationName || 'Anonymous',
        operationType: this.getOperationType(dto.query),
        durationMs,
        responseSize: JSON.stringify(result).length,
        requestSize: JSON.stringify(dto).length,
        statusCode: result.errors ? 400 : 200,
        errorMessage: result.errors?.map(e => e.message).join(', '),
        clientId: dto.context?.clientId,
        userId: dto.context?.userId,
        traceId,
        spanId,
      });

      return result;
    } catch (error) {
      const durationMs = Date.now() - startTime;

      await this.recordMetrics({
        gatewayId: gateway.id,
        operationName: dto.operationName || 'Anonymous',
        operationType: this.getOperationType(dto.query),
        durationMs,
        responseSize: 0,
        requestSize: JSON.stringify(dto).length,
        statusCode: 500,
        errorMessage: error.message,
        clientId: dto.context?.clientId,
        userId: dto.context?.userId,
        traceId,
        spanId,
      });

      throw error;
    }
  }

  private async executeAgainstGateway(
    gateway: FederationGatewayEntity,
    dto: QueryExecutionDto,
    policies: FederationPolicyEntity[]
  ): Promise<QueryExecutionResultDto> {
    // This is a placeholder for actual GraphQL execution
    // In production, this would:
    // 1. Parse and validate the query against the supergraph schema
    // 2. Apply policies (rate limiting, auth, etc.)
    // 3. Execute the query using the gateway engine
    // 4. Return results

    this.logger.debug(`Executing query on gateway ${gateway.id}: ${dto.query.substring(0, 100)}...`);

    // Simulate execution
    await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 10));

    return {
      data: { message: 'Query executed successfully (simulated)' },
      extensions: {
        tracing: {
          version: 1,
          startTime: new Date().toISOString(),
          endTime: new Date().toISOString(),
          duration: 1000000, // nanoseconds
        },
      },
    };
  }

  private filterApplicablePolicies(
    policies: FederationPolicyEntity[],
    dto: QueryExecutionDto
  ): FederationPolicyEntity[] {
    // Filter policies based on match conditions
    return policies.filter(policy => {
      if (!policy.enabled) return false;
      if (!policy.matchConditions) return true;

      const conditions = policy.matchConditions;

      // Check operation type
      if (conditions.operations?.length) {
        const opType = this.getOperationType(dto.query);
        if (!conditions.operations.includes(opType)) return false;
      }

      // Check roles
      if (conditions.roles?.length && dto.context?.userRoles) {
        const hasRole = conditions.roles.some(role => dto.context!.userRoles!.includes(role));
        if (!hasRole) return false;
      }

      // Check clients
      if (conditions.clients?.length && dto.context?.clientId) {
        if (!conditions.clients.includes(dto.context.clientId)) return false;
      }

      return true;
    });
  }

  private getOperationType(query: string): 'query' | 'mutation' | 'subscription' {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.startsWith('mutation')) return 'mutation';
    if (trimmed.startsWith('subscription')) return 'subscription';
    return 'query';
  }

  // ==================== METRICS ====================

  private async recordMetrics(data: {
    gatewayId: string;
    operationName: string;
    operationType: 'query' | 'mutation' | 'subscription';
    durationMs: number;
    responseSize: number;
    requestSize: number;
    statusCode: number;
    errorMessage?: string;
    clientId?: string;
    userId?: string;
    traceId?: string;
    spanId?: string;
  }): Promise<void> {
    const metrics = this.metricsRepository.create(data);
    await this.metricsRepository.save(metrics);
  }

  async getGatewayMetrics(gatewayId: string, options?: {
    since?: Date;
    until?: Date;
    operationName?: string;
    limit?: number;
  }): Promise<GatewayMetricsEntity[]> {
    const qb = this.metricsRepository.createQueryBuilder('m')
      .where('m.gatewayId = :gatewayId', { gatewayId });

    if (options?.since) {
      qb.andWhere('m.timestamp >= :since', { since: options.since });
    }

    if (options?.until) {
      qb.andWhere('m.timestamp <= :until', { until: options.until });
    }

    if (options?.operationName) {
      qb.andWhere('m.operationName = :operationName', { operationName: options.operationName });
    }

    return qb
      .orderBy('m.timestamp', 'DESC')
      .take(options?.limit || 1000)
      .getMany();
  }

  async getGatewayStatistics(gatewayId: string): Promise<any> {
    const gateway = await this.getGateway(gatewayId);
    const subgraphs = await this.listSubgraphs(gatewayId);

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const metrics = await this.getGatewayMetrics(gatewayId, { since });

    const totalRequests = metrics.length;
    const errorRequests = metrics.filter(m => m.statusCode >= 400).length;
    const avgLatency = totalRequests > 0
      ? metrics.reduce((sum, m) => sum + m.durationMs, 0) / totalRequests
      : 0;

    const p50Latency = this.percentile(
      metrics.map(m => m.durationMs).sort((a, b) => a - b),
      50
    );
    const p99Latency = this.percentile(
      metrics.map(m => m.durationMs).sort((a, b) => a - b),
      99
    );

    const subgraphStats = await Promise.all(
      subgraphs.map(async (sg) => {
        const sgMetrics = metrics.filter(m =>
          m.subgraphTimings && sg.name in m.subgraphTimings
        );
        return {
          name: sg.name,
          status: sg.status,
          requests: sgMetrics.length,
          avgLatency: sgMetrics.length > 0
            ? sgMetrics.reduce((sum, m) => sum + (m.subgraphTimings?.[sg.name] || 0), 0) / sgMetrics.length
            : 0,
          health: sg.healthStatus,
        };
      })
    );

    return {
      gatewayId,
      name: gateway.name,
      status: gateway.status,
      version: gateway.version,
      lastCompositionAt: gateway.lastCompositionAt,
      subgraphs: subgraphStats,
      metrics: {
        totalRequests,
        errorRequests,
        errorRate: totalRequests > 0 ? (errorRequests / totalRequests) * 100 : 0,
        avgLatencyMs: avgLatency,
        p50LatencyMs: p50Latency,
        p99LatencyMs: p99Latency,
        requestsByType: {
          query: metrics.filter(m => m.operationType === 'query').length,
          mutation: metrics.filter(m => m.operationType === 'mutation').length,
          subscription: metrics.filter(m => m.operationType === 'subscription').length,
        },
      },
    };
  }

  private percentile(arr: number[], p: number): number {
    if (arr.length === 0) return 0;
    const index = Math.ceil(p / 100 * arr.length) - 1;
    return arr[Math.max(0, index)];
  }

  // ==================== VALIDATION UTILITIES ====================

  private async validateSchema(schemaSdl: string): Promise<{ valid: boolean; errors: string[] }> {
    // In production, use graphql-js to validate
    // For now, basic validation
    const errors: string[] = [];

    if (!schemaSdl || schemaSdl.trim().length === 0) {
      errors.push('Schema SDL is empty');
    }

    if (!schemaSdl.includes('type Query')) {
      errors.push('Schema must define a Query type');
    }

    return { valid: errors.length === 0, errors };
  }

  private computeSchemaHash(schemaSdl: string): string {
    // Simple hash for change detection
    let hash = 0;
    for (let i = 0; i < schemaSdl.length; i++) {
      const char = schemaSdl.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }

  private generateTraceId(): string {
    return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  }

  private generateSpanId(): string {
    return Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async healthCheckSubgraphs(): Promise<void> {
    this.logger.debug('Running subgraph health checks');

    const gateways = await this.gatewayRepository.find({
      where: { status: In([GatewayStatus.ACTIVE, GatewayStatus.DEGRADED]), deletedAt: IsNull() },
    });

    for (const gateway of gateways) {
      const subgraphs = await this.listSubgraphs(gateway.id, { status: 'active' });

      for (const subgraph of subgraphs) {
        try {
          await this.checkSubgraphHealth(subgraph.id);
        } catch (error) {
          this.logger.error(`Health check failed for subgraph ${subgraph.id}: ${error.message}`);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldMetrics(): Promise<void> {
    this.logger.debug('Cleaning up old metrics');

    const retentionDays = this.configService.get('GATEWAY_METRICS_RETENTION_DAYS', 30);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.metricsRepository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} old metric records`);
  }
}