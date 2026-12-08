import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import {
  ApiSubgraph,
  ApiComposition,
  CompositionSubgraph,
  ApiGateway,
  GatewayPolicy,
  GatewayRoute,
  SchemaChange,
  ApiMeshAnalytics,
  ApiDocumentation,
  SubgraphStatus,
  CompositionStatus,
  GatewayStatus,
  SchemaChangeType,
  ApiMeshPolicyType,
} from '../entities/api-composition.entity';
import {
  CreateSubgraphDto,
  UpdateSubgraphDto,
  SubgraphFilterDto,
  CreateCompositionDto,
  UpdateCompositionDto,
  CompositionFilterDto,
  CreateGatewayDto,
  UpdateGatewayDto,
  GatewayFilterDto,
  CreatePolicyDto,
  UpdatePolicyDto,
  PolicyFilterDto,
  CreateRouteDto,
  UpdateRouteDto,
  SchemaChangeFilterDto,
  AnalyticsFilterDto,
  CreateDocumentationDto,
} from '../dto/api-composition.dto';
import { Organization, User } from '../../iam/entities';

@Injectable()
export class ApiCompositionService {
  constructor(
    @InjectRepository(ApiSubgraph)
    private readonly subgraphRepository: Repository<ApiSubgraph>,
    @InjectRepository(ApiComposition)
    private readonly compositionRepository: Repository<ApiComposition>,
    @InjectRepository(CompositionSubgraph)
    private readonly compositionSubgraphRepository: Repository<CompositionSubgraph>,
    @InjectRepository(ApiGateway)
    private readonly gatewayRepository: Repository<ApiGateway>,
    @InjectRepository(GatewayPolicy)
    private readonly policyRepository: Repository<GatewayPolicy>,
    @InjectRepository(GatewayRoute)
    private readonly routeRepository: Repository<GatewayRoute>,
    @InjectRepository(SchemaChange)
    private readonly schemaChangeRepository: Repository<SchemaChange>,
    @InjectRepository(ApiMeshAnalytics)
    private readonly analyticsRepository: Repository<ApiMeshAnalytics>,
    @InjectRepository(ApiDocumentation)
    private readonly documentationRepository: Repository<ApiDocumentation>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== SUBGRAPHS ====================

  async createSubgraph(
    organizationId: string,
    userId: string,
    dto: CreateSubgraphDto,
  ): Promise<ApiSubgraph> {
    const subgraph = this.subgraphRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    const savedSubgraph = await this.subgraphRepository.save(subgraph);

    this.eventEmitter.emit('api_composition.subgraph.created', {
      subgraphId: savedSubgraph.id,
      organizationId,
      createdBy: userId,
    });

    return savedSubgraph;
  }

  async getSubgraphById(id: string, organizationId: string): Promise<ApiSubgraph> {
    const subgraph = await this.subgraphRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'compositions'],
    });

    if (!subgraph) {
      throw new NotFoundException(`Subgraph with ID ${id} not found`);
    }

    return subgraph;
  }

  async getSubgraphs(
    organizationId: string,
    filter: SubgraphFilterDto,
  ): Promise<{ subgraphs: ApiSubgraph[]; total: number }> {
    const queryBuilder = this.subgraphRepository
      .createQueryBuilder('subgraph')
      .where('subgraph.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('subgraph.status = :status', { status: filter.status });
    }

    if (filter.tags && filter.tags.length > 0) {
      queryBuilder.andWhere('subgraph.tags && :tags', { tags: filter.tags });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const subgraphs = await queryBuilder
      .orderBy(`subgraph.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { subgraphs, total };
  }

  async updateSubgraph(
    id: string,
    organizationId: string,
    dto: UpdateSubgraphDto,
  ): Promise<ApiSubgraph> {
    const subgraph = await this.getSubgraphById(id, organizationId);

    // Detect schema changes if schema updated
    if (dto.schema && dto.schema !== subgraph.schema) {
      await this.detectSchemaChanges(subgraph, dto.schema, organizationId);
    }

    Object.assign(subgraph, dto);

    if (dto.schema) {
      subgraph.lastSchemaUpdate = new Date();
      subgraph.schemaVersion += 1;
    }

    return this.subgraphRepository.save(subgraph);
  }

  async updateSubgraphSchema(
    id: string,
    organizationId: string,
    schema: string,
    schemaSDL?: Record<string, any>,
  ): Promise<ApiSubgraph> {
    const subgraph = await this.getSubgraphById(id, organizationId);

    await this.detectSchemaChanges(subgraph, schema, organizationId);

    subgraph.schema = schema;
    subgraph.schemaSDL = schemaSDL || subgraph.schemaSDL;
    subgraph.lastSchemaUpdate = new Date();
    subgraph.schemaVersion += 1;

    return this.subgraphRepository.save(subgraph);
  }

  async checkSubgraphHealth(id: string, organizationId: string): Promise<any> {
    const subgraph = await this.getSubgraphById(id, organizationId);

    // This would perform actual health check
    // For now, return mock health
    const health = {
      healthy: true,
      latency: Math.floor(Math.random() * 100) + 10,
      timestamp: new Date(),
    };

    subgraph.lastHealthCheck = new Date();
    subgraph.status = health.healthy ? SubgraphStatus.ACTIVE : SubgraphStatus.DEGRADED;
    subgraph.healthCheck = health;
    await this.subgraphRepository.save(subgraph);

    return health;
  }

  async deleteSubgraph(id: string, organizationId: string): Promise<void> {
    const subgraph = await this.getSubgraphById(id, organizationId);

    // Check if used in compositions
    const compositions = await this.compositionSubgraphRepository.count({
      where: { subgraphId: id, isActive: true },
    });

    if (compositions > 0) {
      throw new BadRequestException('Cannot delete subgraph used in active compositions');
    }

    await this.subgraphRepository.remove(subgraph);
  }

  // ==================== COMPOSITIONS ====================

  async createComposition(
    organizationId: string,
    userId: string,
    dto: CreateCompositionDto,
  ): Promise<ApiComposition> {
    // Validate all subgraphs exist and belong to organization
    for (const config of dto.subgraphConfigs) {
      const subgraph = await this.subgraphRepository.findOne({
        where: { id: config.subgraphId, organizationId },
      });
      if (!subgraph) {
        throw new NotFoundException(`Subgraph ${config.subgraphId} not found`);
      }
    }

    const composition = this.compositionRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    const savedComposition = await this.compositionRepository.save(composition);

    // Create composition subgraph relations
    for (const config of dto.subgraphConfigs) {
      const compSubgraph = this.compositionSubgraphRepository.create({
        compositionId: savedComposition.id,
        subgraphId: config.subgraphId,
        config: config.config || {},
        isActive: config.isActive !== false,
      });
      await this.compositionSubgraphRepository.save(compSubgraph);
    }

    this.eventEmitter.emit('api_composition.composition.created', {
      compositionId: savedComposition.id,
      organizationId,
      createdBy: userId,
    });

    return this.getCompositionById(savedComposition.id, organizationId);
  }

  async getCompositionById(id: string, organizationId: string): Promise<ApiComposition> {
    const composition = await this.compositionRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'compositionSubgraphs', 'compositionSubgraphs.subgraph'],
    });

    if (!composition) {
      throw new NotFoundException(`Composition with ID ${id} not found`);
    }

    return composition;
  }

  async getCompositions(
    organizationId: string,
    filter: CompositionFilterDto,
  ): Promise<{ compositions: ApiComposition[]; total: number }> {
    const queryBuilder = this.compositionRepository
      .createQueryBuilder('composition')
      .where('composition.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('composition.status = :status', { status: filter.status });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const compositions = await queryBuilder
      .orderBy(`composition.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { compositions, total };
  }

  async composeSchema(id: string, organizationId: string): Promise<ApiComposition> {
    const composition = await this.getCompositionById(id, organizationId);

    composition.status = CompositionStatus.COMPOSING;
    await this.compositionRepository.save(composition);

    try {
      // This would perform actual schema composition using Apollo Federation or similar
      // For now, simulate composition
      const composedSchema = await this.performComposition(composition);

      composition.composedSchema = composedSchema.schema;
      composition.composedSchemaSDL = composedSchema.schemaSDL;
      composition.status = CompositionStatus.COMPOSED;
      composition.composedAt = new Date();
      composition.version += 1;

      await this.compositionRepository.save(composition);

      this.eventEmitter.emit('api_composition.composition.composed', {
        compositionId: composition.id,
        organizationId,
      });

      return composition;
    } catch (error) {
      composition.status = CompositionStatus.FAILED;
      composition.errorDetails = { message: error.message, stack: error.stack };
      await this.compositionRepository.save(composition);

      this.eventEmitter.emit('api_composition.composition.failed', {
        compositionId: composition.id,
        organizationId,
        error: error.message,
      });

      throw error;
    }
  }

  async publishComposition(id: string, organizationId: string, userId: string): Promise<ApiComposition> {
    const composition = await this.getCompositionById(id, organizationId);

    if (composition.status !== CompositionStatus.COMPOSED) {
      throw new BadRequestException('Can only publish composed schemas');
    }

    composition.status = CompositionStatus.PUBLISHED;
    composition.publishedBy = userId;
    composition.publishedAt = new Date();

    // Update linked gateways
    await this.gatewayRepository.update(
      { compositionId: id },
      { status: GatewayStatus.HEALTHY },
    );

    const savedComposition = await this.compositionRepository.save(composition);

    this.eventEmitter.emit('api_composition.composition.published', {
      compositionId: composition.id,
      organizationId,
      publishedBy: userId,
    });

    return savedComposition;
  }

  async rollbackComposition(id: string, organizationId: string): Promise<ApiComposition> {
    const composition = await this.getCompositionById(id, organizationId);

    if (!composition.previousCompositionId) {
      throw new BadRequestException('No previous composition to rollback to');
    }

    const previousComposition = await this.compositionRepository.findOne({
      where: { id: composition.previousCompositionId },
    });

    if (!previousComposition) {
      throw new NotFoundException('Previous composition not found');
    }

    composition.status = CompositionStatus.ROLLED_BACK;
    composition.composedSchema = previousComposition.composedSchema;
    composition.composedSchemaSDL = previousComposition.composedSchemaSDL;
    composition.version = previousComposition.version;

    return this.compositionRepository.save(composition);
  }

  async updateComposition(
    id: string,
    organizationId: string,
    dto: UpdateCompositionDto,
  ): Promise<ApiComposition> {
    const composition = await this.getCompositionById(id, organizationId);

    if (composition.status === CompositionStatus.PUBLISHED) {
      throw new BadRequestException('Cannot update published composition; create new version');
    }

    Object.assign(composition, dto);

    if (dto.subgraphConfigs) {
      // Update composition subgraph relations
      await this.compositionSubgraphRepository.delete({ compositionId: id });

      for (const config of dto.subgraphConfigs) {
        const compSubgraph = this.compositionSubgraphRepository.create({
          compositionId: composition.id,
          subgraphId: config.subgraphId,
          config: config.config || {},
          isActive: config.isActive !== false,
        });
        await this.compositionSubgraphRepository.save(compSubgraph);
      }
    }

    return this.compositionRepository.save(composition);
  }

  async deleteComposition(id: string, organizationId: string): Promise<void> {
    const composition = await this.getCompositionById(id, organizationId);

    if (composition.status === CompositionStatus.PUBLISHED) {
      throw new BadRequestException('Cannot delete published composition; unpublish first');
    }

    await this.compositionRepository.remove(composition);
  }

  // ==================== GATEWAYS ====================

  async createGateway(
    organizationId: string,
    userId: string,
    dto: CreateGatewayDto,
  ): Promise<ApiGateway> {
    if (dto.compositionId) {
      const composition = await this.compositionRepository.findOne({
        where: { id: dto.compositionId, organizationId },
      });
      if (!composition) {
        throw new NotFoundException(`Composition ${dto.compositionId} not found`);
      }
    }

    const gateway = this.gatewayRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.gatewayRepository.save(gateway);
  }

  async getGatewayById(id: string, organizationId: string): Promise<ApiGateway> {
    const gateway = await this.gatewayRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'composition', 'policies', 'routes'],
    });

    if (!gateway) {
      throw new NotFoundException(`Gateway with ID ${id} not found`);
    }

    return gateway;
  }

  async getGateways(
    organizationId: string,
    filter: GatewayFilterDto,
  ): Promise<{ gateways: ApiGateway[]; total: number }> {
    const queryBuilder = this.gatewayRepository
      .createQueryBuilder('gateway')
      .leftJoinAndSelect('gateway.composition', 'composition')
      .where('gateway.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('gateway.status = :status', { status: filter.status });
    }

    if (filter.compositionId) {
      queryBuilder.andWhere('gateway.compositionId = :compositionId', { compositionId: filter.compositionId });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const gateways = await queryBuilder
      .orderBy(`gateway.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { gateways, total };
  }

  async updateGateway(
    id: string,
    organizationId: string,
    dto: UpdateGatewayDto,
  ): Promise<ApiGateway> {
    const gateway = await this.getGatewayById(id, organizationId);

    if (dto.compositionId) {
      const composition = await this.compositionRepository.findOne({
        where: { id: dto.compositionId, organizationId },
      });
      if (!composition) {
        throw new NotFoundException(`Composition ${dto.compositionId} not found`);
      }
    }

    Object.assign(gateway, dto);
    return this.gatewayRepository.save(gateway);
  }

  async checkGatewayHealth(id: string, organizationId: string): Promise<any> {
    const gateway = await this.getGatewayById(id, organizationId);

    // This would perform actual health check
    const health = {
      healthy: true,
      latency: Math.floor(Math.random() * 50) + 5,
      timestamp: new Date(),
      subgraphs: {},
    };

    gateway.lastHealthCheck = new Date();
    gateway.status = health.healthy ? GatewayStatus.HEALTHY : GatewayStatus.DEGRADED;
    gateway.healthMetrics = health;
    await this.gatewayRepository.save(gateway);

    return health;
  }

  async deleteGateway(id: string, organizationId: string): Promise<void> {
    const gateway = await this.getGatewayById(id, organizationId);
    await this.gatewayRepository.remove(gateway);
  }

  // ==================== POLICIES ====================

  async createPolicy(
    gatewayId: string,
    organizationId: string,
    dto: CreatePolicyDto,
  ): Promise<GatewayPolicy> {
    const gateway = await this.getGatewayById(gatewayId, organizationId);

    const policy = this.policyRepository.create({
      ...dto,
      gatewayId,
    });

    return this.policyRepository.save(policy);
  }

  async getPolicies(
    gatewayId: string,
    organizationId: string,
    filter: PolicyFilterDto,
  ): Promise<GatewayPolicy[]> {
    await this.getGatewayById(gatewayId, organizationId);

    const queryBuilder = this.policyRepository
      .createQueryBuilder('policy')
      .where('policy.gatewayId = :gatewayId', { gatewayId });

    if (filter.policyType) {
      queryBuilder.andWhere('policy.policyType = :policyType', { policyType: filter.policyType });
    }

    if (filter.isEnabled !== undefined) {
      queryBuilder.andWhere('policy.isEnabled = :isEnabled', { isEnabled: filter.isEnabled });
    }

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    return queryBuilder
      .orderBy('policy.priority', 'DESC')
      .addOrderBy('policy.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
  }

  async updatePolicy(
    id: string,
    organizationId: string,
    dto: UpdatePolicyDto,
  ): Promise<GatewayPolicy> {
    const policy = await this.policyRepository.findOne({
      where: { id, gateway: { organizationId } },
    });

    if (!policy) {
      throw new NotFoundException(`Policy with ID ${id} not found`);
    }

    Object.assign(policy, dto);
    return this.policyRepository.save(policy);
  }

  async deletePolicy(id: string, organizationId: string): Promise<void> {
    const policy = await this.policyRepository.findOne({
      where: { id, gateway: { organizationId } },
    });

    if (!policy) {
      throw new NotFoundException(`Policy with ID ${id} not found`);
    }

    await this.policyRepository.remove(policy);
  }

  // ==================== ROUTES ====================

  async createRoute(
    gatewayId: string,
    organizationId: string,
    dto: CreateRouteDto,
  ): Promise<GatewayRoute> {
    const gateway = await this.getGatewayById(gatewayId, organizationId);

    if (dto.subgraphId) {
      const subgraph = await this.subgraphRepository.findOne({
        where: { id: dto.subgraphId, organizationId },
      });
      if (!subgraph) {
        throw new NotFoundException(`Subgraph ${dto.subgraphId} not found`);
      }
    }

    const route = this.routeRepository.create({
      ...dto,
      gatewayId,
    });

    return this.routeRepository.save(route);
  }

  async getRoutes(gatewayId: string, organizationId: string): Promise<GatewayRoute[]> {
    await this.getGatewayById(gatewayId, organizationId);

    return this.routeRepository.find({
      where: { gatewayId },
      order: { priority: 'DESC', path: 'ASC' },
    });
  }

  async updateRoute(
    id: string,
    organizationId: string,
    dto: UpdateRouteDto,
  ): Promise<GatewayRoute> {
    const route = await this.routeRepository.findOne({
      where: { id, gateway: { organizationId } },
    });

    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`);
    }

    Object.assign(route, dto);
    return this.routeRepository.save(route);
  }

  async deleteRoute(id: string, organizationId: string): Promise<void> {
    const route = await this.routeRepository.findOne({
      where: { id, gateway: { organizationId } },
    });

    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`);
    }

    await this.routeRepository.remove(route);
  }

  // ==================== SCHEMA CHANGES ====================

  async getSchemaChanges(
    organizationId: string,
    filter: SchemaChangeFilterDto,
  ): Promise<{ changes: SchemaChange[]; total: number }> {
    const queryBuilder = this.schemaChangeRepository
      .createQueryBuilder('change')
      .leftJoinAndSelect('change.subgraph', 'subgraph')
      .leftJoinAndSelect('change.composition', 'composition')
      .where('change.organizationId = :organizationId', { organizationId });

    if (filter.subgraphId) {
      queryBuilder.andWhere('change.subgraphId = :subgraphId', { subgraphId: filter.subgraphId });
    }

    if (filter.compositionId) {
      queryBuilder.andWhere('change.compositionId = :compositionId', { compositionId: filter.compositionId });
    }

    if (filter.changeType) {
      queryBuilder.andWhere('change.changeType = :changeType', { changeType: filter.changeType });
    }

    if (filter.isBreaking !== undefined) {
      queryBuilder.andWhere('change.isBreaking = :isBreaking', { isBreaking: filter.isBreaking });
    }

    if (filter.startDate) {
      queryBuilder.andWhere('change.detectedAt >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('change.detectedAt <= :endDate', { endDate: filter.endDate });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const changes = await queryBuilder
      .orderBy('change.detectedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { changes, total };
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(
    organizationId: string,
    filter: AnalyticsFilterDto,
  ): Promise<ApiMeshAnalytics[]> {
    const queryBuilder = this.analyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId });

    if (filter.startDate) {
      queryBuilder.andWhere('analytics.date >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('analytics.date <= :endDate', { endDate: filter.endDate });
    }

    if (filter.gatewayId) {
      queryBuilder.andWhere('analytics.gatewayId = :gatewayId', { gatewayId: filter.gatewayId });
    }

    return queryBuilder.orderBy('analytics.date', 'DESC').getMany();
  }

  async recordAnalytics(analytics: Partial<ApiMeshAnalytics>): Promise<void> {
    const existing = await this.analyticsRepository.findOne({
      where: {
        date: analytics.date,
        organizationId: analytics.organizationId,
        gatewayId: analytics.gatewayId,
      },
    });

    if (existing) {
      Object.assign(existing, analytics);
      await this.analyticsRepository.save(existing);
    } else {
      await this.analyticsRepository.save(this.analyticsRepository.create(analytics));
    }
  }

  // ==================== DOCUMENTATION ====================

  async createDocumentation(
    organizationId: string,
    userId: string,
    dto: CreateDocumentationDto,
  ): Promise<ApiDocumentation> {
    if (dto.subgraphId) {
      const subgraph = await this.subgraphRepository.findOne({
        where: { id: dto.subgraphId, organizationId },
      });
      if (!subgraph) {
        throw new NotFoundException(`Subgraph ${dto.subgraphId} not found`);
      }
    }

    if (dto.compositionId) {
      const composition = await this.compositionRepository.findOne({
        where: { id: dto.compositionId, organizationId },
      });
      if (!composition) {
        throw new NotFoundException(`Composition ${dto.compositionId} not found`);
      }
    }

    const doc = this.documentationRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.documentationRepository.save(doc);
  }

  async getDocumentation(
    organizationId: string,
    subgraphId?: string,
    compositionId?: string,
  ): Promise<ApiDocumentation[]> {
    const queryBuilder = this.documentationRepository
      .createQueryBuilder('doc')
      .where('doc.organizationId = :organizationId', { organizationId });

    if (subgraphId) {
      queryBuilder.andWhere('doc.subgraphId = :subgraphId', { subgraphId });
    }

    if (compositionId) {
      queryBuilder.andWhere('doc.compositionId = :compositionId', { compositionId });
    }

    return queryBuilder.orderBy('doc.createdAt', 'DESC').getMany();
  }

  // ==================== PRIVATE METHODS ====================

  private async detectSchemaChanges(
    subgraph: ApiSubgraph,
    newSchema: string,
    organizationId: string,
  ): Promise<void> {
    // This would compare old and new schema to detect changes
    // For now, create a mock change record
    const change = this.schemaChangeRepository.create({
      organizationId,
      subgraphId: subgraph.id,
      changeType: SchemaChangeType.NON_BREAKING,
      typeName: 'Query',
      fieldName: 'newField',
      description: 'Schema updated',
      isBreaking: false,
      oldValue: {},
      newValue: {},
      detectedAt: new Date(),
    });

    await this.schemaChangeRepository.save(change);
  }

  private async performComposition(composition: ApiComposition): Promise<any> {
    // This would use Apollo Federation or similar to compose schemas
    // For now, return mock composed schema
    return {
      schema: `
        type Query {
          _service: _Service!
        }
        type _Service {
          sdl: String
        }
      `,
      schemaSDL: {
        queryType: { name: 'Query' },
        mutationType: null,
        subscriptionType: null,
        types: [],
        directives: [],
      },
    };
  }
}