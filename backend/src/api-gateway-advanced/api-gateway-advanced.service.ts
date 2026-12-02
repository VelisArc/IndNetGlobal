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
  ApiGatewayEntity,
  GatewayType,
  GatewayStatus,
  ApiRouteEntity,
  ApiPolicyEntity,
  ApiConsumerEntity,
  ApiSubscriptionEntity,
  ApiKeyEntity,
  ApiAnalyticsEntity,
  ApiLogEntity,
} from './entities/api-gateway.entity';
import { AuditService } from '../audit/audit.service';

function paginate(query: any, max = 200) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(max, Math.max(1, parseInt(query?.limit, 10) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

@Injectable()
export class ApiGatewayAdvancedService {
  private readonly logger = new Logger(ApiGatewayAdvancedService.name);

  constructor(
    @InjectRepository(ApiGatewayEntity)
    private readonly gatewayRepo: Repository<ApiGatewayEntity>,
    @InjectRepository(ApiRouteEntity)
    private readonly routeRepo: Repository<ApiRouteEntity>,
    @InjectRepository(ApiPolicyEntity)
    private readonly policyRepo: Repository<ApiPolicyEntity>,
    @InjectRepository(ApiConsumerEntity)
    private readonly consumerRepo: Repository<ApiConsumerEntity>,
    @InjectRepository(ApiSubscriptionEntity)
    private readonly subscriptionRepo: Repository<ApiSubscriptionEntity>,
    @InjectRepository(ApiKeyEntity)
    private readonly apiKeyRepo: Repository<ApiKeyEntity>,
    @InjectRepository(ApiAnalyticsEntity)
    private readonly analyticsRepo: Repository<ApiAnalyticsEntity>,
    @InjectRepository(ApiLogEntity)
    private readonly logRepo: Repository<ApiLogEntity>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== GATEWAY MANAGEMENT ====================

  async createGateway(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type?: GatewayType;
      configuration?: Record<string, any>;
      security?: Record<string, any>;
      rateLimiting?: Record<string, any>;
      cors?: Record<string, any>;
      ssl?: Record<string, any>;
      loadBalancing?: Record<string, any>;
      circuitBreaker?: Record<string, any>;
      retryPolicy?: Record<string, any>;
      timeout?: Record<string, any>;
      transformation?: Record<string, any>;
      monitoring?: Record<string, any>;
      logging?: Record<string, any>;
      metadata?: Record<string, any>;
      tags?: string[];
    },
  ): Promise<ApiGatewayEntity> {
    const existing = await this.gatewayRepo.findOne({
      where: { organizationId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Gateway with name ${data.name} already exists`);
    }

    const gateway = this.gatewayRepo.create({
      organizationId,
      ...data,
      type: data.type || GatewayType.REST,
      status: GatewayStatus.ACTIVE,
    });

    const saved = await this.gatewayRepo.save(gateway);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.create',
      entityType: 'api_gateway',
      entityId: saved.id,
      metadata: { name: saved.name, type: saved.type },
    });

    this.eventEmitter.emit('api_gateway.created', { gateway: saved, userId });

    return saved;
  }

  async getGateways(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: ApiGatewayEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.gatewayRepo
      .createQueryBuilder('gateway')
      .where('gateway.organizationId = :organizationId', { organizationId })
      .andWhere('gateway.deletedAt IS NULL');

    if (query.status) qb.andWhere('gateway.status = :status', { status: query.status });
    if (query.type) qb.andWhere('gateway.type = :type', { type: query.type });
    if (query.q) qb.andWhere('(gateway.name ILIKE :q OR gateway.description ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('gateway.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getGateway(organizationId: string, id: string): Promise<ApiGatewayEntity> {
    const gateway = await this.gatewayRepo.findOne({
      where: { id, organizationId },
      relations: ['routes', 'policies', 'consumers'],
    });
    if (!gateway) throw new NotFoundException('Gateway not found');
    return gateway;
  }

  async updateGateway(
    organizationId: string,
    id: string,
    userId: string,
    data: Partial<ApiGatewayEntity>,
  ): Promise<ApiGatewayEntity> {
    const gateway = await this.getGateway(organizationId, id);
    Object.assign(gateway, data);
    const saved = await this.gatewayRepo.save(gateway);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.update',
      entityType: 'api_gateway',
      entityId: saved.id,
      metadata: { changes: Object.keys(data) },
    });

    this.eventEmitter.emit('api_gateway.updated', { gateway: saved, userId });
    return saved;
  }

  async deleteGateway(organizationId: string, id: string, userId: string): Promise<void> {
    const gateway = await this.getGateway(organizationId, id);
    gateway.deletedAt = new Date();
    await this.gatewayRepo.save(gateway);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.delete',
      entityType: 'api_gateway',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.deleted', { gatewayId: id, userId });
  }

  // ==================== ROUTE MANAGEMENT ====================

  async createRoute(
    organizationId: string,
    userId: string,
    gatewayId: string,
    data: {
      path: string;
      methods: string[];
      name?: string;
      description?: string;
      upstream?: Record<string, any>;
      matching?: Record<string, any>;
      plugins?: Record<string, any>;
      requestValidation?: Record<string, any>;
      responseValidation?: Record<string, any>;
      transformation?: Record<string, any>;
      rateLimiting?: Record<string, any>;
      authentication?: Record<string, any>;
      authorization?: Record<string, any>;
      cors?: Record<string, any>;
      timeout?: Record<string, any>;
      retryPolicy?: Record<string, any>;
      circuitBreaker?: Record<string, any>;
      loadBalancing?: Record<string, any>;
      metadata?: Record<string, any>;
      priority?: number;
    },
  ): Promise<ApiRouteEntity> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    const existing = await this.routeRepo.findOne({
      where: { gatewayId, path: data.path },
    });
    if (existing) {
      throw new ConflictException(`Route with path ${data.path} already exists`);
    }

    const route = this.routeRepo.create({
      gatewayId,
      organizationId,
      ...data,
      isActive: true,
    });

    const saved = await this.routeRepo.save(route);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.route.create',
      entityType: 'api_route',
      entityId: saved.id,
      metadata: { gatewayId, path: saved.path, methods: saved.methods },
    });

    this.eventEmitter.emit('api_gateway.route.created', { route: saved, userId });
    return saved;
  }

  async getRoutes(
    organizationId: string,
    gatewayId: string,
    query: any = {},
  ): Promise<{ data: ApiRouteEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.routeRepo
      .createQueryBuilder('route')
      .where('route.gatewayId = :gatewayId', { gatewayId })
      .andWhere('route.organizationId = :organizationId', { organizationId })
      .andWhere('route.deletedAt IS NULL');

    if (query.isActive !== undefined) qb.andWhere('route.isActive = :isActive', { isActive: query.isActive });
    if (query.method) qb.andWhere(':method = ANY(route.methods)', { method: query.method });
    if (query.q) qb.andWhere('(route.path ILIKE :q OR route.name ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('route.priority', 'DESC').addOrderBy('route.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getRoute(organizationId: string, gatewayId: string, id: string): Promise<ApiRouteEntity> {
    const route = await this.routeRepo.findOne({
      where: { id, gatewayId, organizationId },
      relations: ['policies', 'analytics'],
    });
    if (!route) throw new NotFoundException('Route not found');
    return route;
  }

  async updateRoute(
    organizationId: string,
    gatewayId: string,
    id: string,
    userId: string,
    data: Partial<ApiRouteEntity>,
  ): Promise<ApiRouteEntity> {
    const route = await this.getRoute(organizationId, gatewayId, id);
    Object.assign(route, data);
    const saved = await this.routeRepo.save(route);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.route.update',
      entityType: 'api_route',
      entityId: saved.id,
      metadata: { changes: Object.keys(data) },
    });

    this.eventEmitter.emit('api_gateway.route.updated', { route: saved, userId });
    return saved;
  }

  async deleteRoute(organizationId: string, gatewayId: string, id: string, userId: string): Promise<void> {
    const route = await this.getRoute(organizationId, gatewayId, id);
    route.deletedAt = new Date();
    await this.routeRepo.save(route);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.route.delete',
      entityType: 'api_route',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.route.deleted', { routeId: id, userId });
  }

  // ==================== POLICY MANAGEMENT ====================

  async createPolicy(
    organizationId: string,
    userId: string,
    gatewayId: string,
    data: {
      name: string;
      description?: string;
      type: string;
      configuration: Record<string, any>;
      conditions?: Record<string, any>;
      routeId?: string;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<ApiPolicyEntity> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    const existing = await this.policyRepo.findOne({
      where: { gatewayId, name: data.name },
    });
    if (existing) {
      throw new ConflictException(`Policy with name ${data.name} already exists`);
    }

    const policy = this.policyRepo.create({
      gatewayId,
      organizationId,
      ...data,
      isActive: true,
    });

    const saved = await this.policyRepo.save(policy);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.policy.create',
      entityType: 'api_policy',
      entityId: saved.id,
      metadata: { gatewayId, type: saved.type, name: saved.name },
    });

    this.eventEmitter.emit('api_gateway.policy.created', { policy: saved, userId });
    return saved;
  }

  async getPolicies(
    organizationId: string,
    gatewayId: string,
    routeId?: string,
  ): Promise<ApiPolicyEntity[]> {
    const qb = this.policyRepo
      .createQueryBuilder('policy')
      .where('policy.gatewayId = :gatewayId', { gatewayId })
      .andWhere('policy.organizationId = :organizationId', { organizationId })
      .andWhere('policy.deletedAt IS NULL');

    if (routeId) {
      qb.andWhere('policy.routeId = :routeId', { routeId });
    }

    return qb.orderBy('policy.priority', 'DESC').addOrderBy('policy.createdAt', 'DESC').getMany();
  }

  async updatePolicy(
    organizationId: string,
    gatewayId: string,
    id: string,
    userId: string,
    data: Partial<ApiPolicyEntity>,
  ): Promise<ApiPolicyEntity> {
    const policy = await this.policyRepo.findOne({
      where: { id, gatewayId, organizationId },
    });
    if (!policy) throw new NotFoundException('Policy not found');

    Object.assign(policy, data);
    const saved = await this.policyRepo.save(policy);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.policy.update',
      entityType: 'api_policy',
      entityId: saved.id,
      metadata: { changes: Object.keys(data) },
    });

    this.eventEmitter.emit('api_gateway.policy.updated', { policy: saved, userId });
    return saved;
  }

  async deletePolicy(organizationId: string, gatewayId: string, id: string, userId: string): Promise<void> {
    const policy = await this.policyRepo.findOne({
      where: { id, gatewayId, organizationId },
    });
    if (!policy) throw new NotFoundException('Policy not found');

    policy.deletedAt = new Date();
    await this.policyRepo.save(policy);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.policy.delete',
      entityType: 'api_policy',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.policy.deleted', { policyId: id, userId });
  }

  // ==================== CONSUMER MANAGEMENT ====================

  async createConsumer(
    organizationId: string,
    userId: string,
    data: {
      username: string;
      email?: string;
      fullName?: string;
      description?: string;
      customId?: Record<string, any>;
      metadata?: Record<string, any>;
      tags?: string[];
      gatewayId?: string;
    },
  ): Promise<ApiConsumerEntity> {
    const existing = await this.consumerRepo.findOne({
      where: { organizationId, username: data.username },
    });
    if (existing) {
      throw new ConflictException(`Consumer with username ${data.username} already exists`);
    }

    if (data.email) {
      const emailExists = await this.consumerRepo.findOne({
        where: { organizationId, email: data.email },
      });
      if (emailExists) {
        throw new ConflictException(`Consumer with email ${data.email} already exists`);
      }
    }

    const consumer = this.consumerRepo.create({
      organizationId,
      ...data,
      isActive: true,
    });

    const saved = await this.consumerRepo.save(consumer);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.consumer.create',
      entityType: 'api_consumer',
      entityId: saved.id,
      metadata: { username: saved.username },
    });

    this.eventEmitter.emit('api_gateway.consumer.created', { consumer: saved, userId });
    return saved;
  }

  async getConsumers(
    organizationId: string,
    query: any = {},
  ): Promise<{ data: ApiConsumerEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query);
    const qb = this.consumerRepo
      .createQueryBuilder('consumer')
      .where('consumer.organizationId = :organizationId', { organizationId })
      .andWhere('consumer.deletedAt IS NULL');

    if (query.isActive !== undefined) qb.andWhere('consumer.isActive = :isActive', { isActive: query.isActive });
    if (query.gatewayId) qb.andWhere('consumer.gatewayId = :gatewayId', { gatewayId: query.gatewayId });
    if (query.q) qb.andWhere('(consumer.username ILIKE :q OR consumer.email ILIKE :q OR consumer.fullName ILIKE :q)', { q: `%${query.q}%` });

    qb.skip(skip).take(limit).orderBy('consumer.createdAt', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  async getConsumer(organizationId: string, id: string): Promise<ApiConsumerEntity> {
    const consumer = await this.consumerRepo.findOne({
      where: { id, organizationId },
      relations: ['subscriptions', 'apiKeys'],
    });
    if (!consumer) throw new NotFoundException('Consumer not found');
    return consumer;
  }

  async updateConsumer(
    organizationId: string,
    id: string,
    userId: string,
    data: Partial<ApiConsumerEntity>,
  ): Promise<ApiConsumerEntity> {
    const consumer = await this.getConsumer(organizationId, id);
    Object.assign(consumer, data);
    const saved = await this.consumerRepo.save(consumer);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.consumer.update',
      entityType: 'api_consumer',
      entityId: saved.id,
      metadata: { changes: Object.keys(data) },
    });

    this.eventEmitter.emit('api_gateway.consumer.updated', { consumer: saved, userId });
    return saved;
  }

  async deleteConsumer(organizationId: string, id: string, userId: string): Promise<void> {
    const consumer = await this.getConsumer(organizationId, id);
    consumer.deletedAt = new Date();
    await this.consumerRepo.save(consumer);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.consumer.delete',
      entityType: 'api_consumer',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.consumer.deleted', { consumerId: id, userId });
  }

  // ==================== SUBSCRIPTION MANAGEMENT ====================

  async createSubscription(
    organizationId: string,
    userId: string,
    consumerId: string,
    data: {
      routeId: string;
      plan: string;
      configuration?: Record<string, any>;
      expiresAt?: Date;
    },
  ): Promise<ApiSubscriptionEntity> {
    const consumer = await this.getConsumer(organizationId, consumerId);
    const route = await this.routeRepo.findOne({
      where: { id: data.routeId, organizationId },
    });
    if (!route) throw new NotFoundException('Route not found');

    const existing = await this.subscriptionRepo.findOne({
      where: { consumerId, routeId: data.routeId },
    });
    if (existing) {
      throw new ConflictException('Subscription already exists for this route');
    }

    const subscription = this.subscriptionRepo.create({
      consumerId,
      organizationId,
      routeId: data.routeId,
      plan: data.plan,
      configuration: data.configuration,
      status: 'pending',
      expiresAt: data.expiresAt,
    });

    const saved = await this.subscriptionRepo.save(subscription);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.subscription.create',
      entityType: 'api_subscription',
      entityId: saved.id,
      metadata: { consumerId, routeId: data.routeId, plan: data.plan },
    });

    this.eventEmitter.emit('api_gateway.subscription.created', { subscription: saved, userId });
    return saved;
  }

  async getSubscriptions(
    organizationId: string,
    consumerId?: string,
    status?: string,
  ): Promise<ApiSubscriptionEntity[]> {
    const qb = this.subscriptionRepo
      .createQueryBuilder('subscription')
      .where('subscription.organizationId = :organizationId', { organizationId })
      .andWhere('subscription.deletedAt IS NULL')
      .leftJoinAndSelect('subscription.route', 'route')
      .leftJoinAndSelect('subscription.consumer', 'consumer');

    if (consumerId) qb.andWhere('subscription.consumerId = :consumerId', { consumerId });
    if (status) qb.andWhere('subscription.status = :status', { status });

    return qb.orderBy('subscription.createdAt', 'DESC').getMany();
  }

  async approveSubscription(
    organizationId: string,
    id: string,
    userId: string,
  ): Promise<ApiSubscriptionEntity> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id, organizationId },
      relations: ['route', 'consumer'],
    });
    if (!subscription) throw new NotFoundException('Subscription not found');

    subscription.status = 'active';
    subscription.startedAt = new Date();
    const saved = await this.subscriptionRepo.save(subscription);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.subscription.approve',
      entityType: 'api_subscription',
      entityId: saved.id,
    });

    this.eventEmitter.emit('api_gateway.subscription.approved', { subscription: saved, userId });
    return saved;
  }

  async cancelSubscription(
    organizationId: string,
    id: string,
    userId: string,
  ): Promise<void> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id, organizationId },
    });
    if (!subscription) throw new NotFoundException('Subscription not found');

    subscription.status = 'cancelled';
    subscription.cancelledAt = new Date();
    await this.subscriptionRepo.save(subscription);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.subscription.cancel',
      entityType: 'api_subscription',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.subscription.cancelled', { subscriptionId: id, userId });
  }

  // ==================== API KEY MANAGEMENT ====================

  async createApiKey(
    organizationId: string,
    userId: string,
    consumerId: string,
    gatewayId: string,
    data: {
      name: string;
      scopes?: string[];
      rateLimiting?: Record<string, any>;
      ipWhitelist?: string[];
      ipBlacklist?: string[];
      expiresAt?: Date;
      metadata?: Record<string, any>;
    },
  ): Promise<{ key: string; keyEntity: ApiKeyEntity }> {
    const consumer = await this.getConsumer(organizationId, consumerId);
    const gateway = await this.getGateway(organizationId, gatewayId);

    const rawKey = `ind_${crypto.randomBytes(32).toString('hex')}`;
    const keyPrefix = `ind_${crypto.randomBytes(8).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const apiKey = this.apiKeyRepo.create({
      consumerId,
      gatewayId,
      organizationId,
      name: data.name,
      keyPrefix,
      keyHash,
      scopes: data.scopes || [],
      rateLimiting: data.rateLimiting || {},
      ipWhitelist: data.ipWhitelist || [],
      ipBlacklist: data.ipBlacklist || [],
      expiresAt: data.expiresAt,
      metadata: data.metadata || {},
      isActive: true,
    });

    const saved = await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.apikey.create',
      entityType: 'api_key',
      entityId: saved.id,
      metadata: { consumerId, name: data.name },
    });

    this.eventEmitter.emit('api_gateway.apikey.created', { apiKey: saved, userId });

    return { key: rawKey, keyEntity: saved };
  }

  async getApiKeys(
    organizationId: string,
    consumerId: string,
  ): Promise<ApiKeyEntity[]> {
    return this.apiKeyRepo.find({
      where: { consumerId, organizationId, deletedAt: null },
      order: { createdAt: 'DESC' },
    });
  }

  async revokeApiKey(
    organizationId: string,
    id: string,
    userId: string,
  ): Promise<void> {
    const apiKey = await this.apiKeyRepo.findOne({
      where: { id, organizationId },
    });
    if (!apiKey) throw new NotFoundException('API key not found');

    apiKey.isActive = false;
    apiKey.deletedAt = new Date();
    await this.apiKeyRepo.save(apiKey);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'api_gateway.apikey.revoke',
      entityType: 'api_key',
      entityId: id,
    });

    this.eventEmitter.emit('api_gateway.apikey.revoked', { apiKeyId: id, userId });
  }

  // ==================== ANALYTICS ====================

  async getGatewayAnalytics(
    organizationId: string,
    gatewayId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ApiAnalyticsEntity[]> {
    return this.analyticsRepo.find({
      where: {
        gatewayId,
        organizationId,
        date: Between(startDate, endDate),
      },
      order: { date: 'ASC' },
    });
  }

  async getRouteAnalytics(
    organizationId: string,
    routeId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ApiAnalyticsEntity[]> {
    return this.analyticsRepo.find({
      where: {
        routeId,
        organizationId,
        date: Between(startDate, endDate),
      },
      order: { date: 'ASC' },
    });
  }

  async getSummary(
    organizationId: string,
    gatewayId: string,
  ): Promise<any> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    const [
      routes,
      activeRoutes,
      consumers,
      activeConsumers,
      subscriptions,
      activeSubscriptions,
      apiKeys,
      activeApiKeys,
      totalRequests,
      totalErrors,
      avgLatency,
    ] = await Promise.all([
      this.routeRepo.count({ where: { gatewayId, organizationId, deletedAt: null } }),
      this.routeRepo.count({ where: { gatewayId, organizationId, isActive: true, deletedAt: null } }),
      this.consumerRepo.count({ where: { gatewayId, organizationId, deletedAt: null } }),
      this.consumerRepo.count({ where: { gatewayId, organizationId, isActive: true, deletedAt: null } }),
      this.subscriptionRepo.count({ where: { organizationId, deletedAt: null } }),
      this.subscriptionRepo.count({ where: { organizationId, status: 'active', deletedAt: null } }),
      this.apiKeyRepo.count({ where: { gatewayId, organizationId, deletedAt: null } }),
      this.apiKeyRepo.count({ where: { gatewayId, organizationId, isActive: true, deletedAt: null } }),
      this.analyticsRepo
        .createQueryBuilder('analytics')
        .select('SUM(analytics.totalRequests)', 'total')
        .where('analytics.gatewayId = :gatewayId', { gatewayId })
        .andWhere('analytics.organizationId = :organizationId', { organizationId })
        .getRawOne(),
      this.analyticsRepo
        .createQueryBuilder('analytics')
        .select('SUM(analytics.failedRequests)', 'total')
        .where('analytics.gatewayId = :gatewayId', { gatewayId })
        .andWhere('analytics.organizationId = :organizationId', { organizationId })
        .getRawOne(),
      this.analyticsRepo
        .createQueryBuilder('analytics')
        .select('AVG(analytics.avgLatencyMs)', 'avg')
        .where('analytics.gatewayId = :gatewayId', { gatewayId })
        .andWhere('analytics.organizationId = :organizationId', { organizationId })
        .getRawOne(),
    ]);

    return {
      gateway: {
        id: gateway.id,
        name: gateway.name,
        type: gateway.type,
        status: gateway.status,
        requestCount: gateway.requestCount,
        errorCount: gateway.errorCount,
        avgLatencyMs: gateway.avgLatencyMs,
      },
      routes: { total: routes, active: activeRoutes },
      consumers: { total: consumers, active: activeConsumers },
      subscriptions: { total: subscriptions, active: activeSubscriptions },
      apiKeys: { total: apiKeys, active: activeApiKeys },
      traffic: {
        totalRequests: parseInt(totalRequests?.total || '0'),
        totalErrors: parseInt(totalErrors?.total || '0'),
        avgLatencyMs: parseFloat(avgLatency?.avg || '0'),
      },
    };
  }

  // ==================== LOGGING ====================

  async logRequest(log: Partial<ApiLogEntity>): Promise<void> {
    const logEntity = this.logRepo.create(log);
    await this.logRepo.save(logEntity);
  }

  async getLogs(
    organizationId: string,
    gatewayId: string,
    query: any = {},
  ): Promise<{ data: ApiLogEntity[]; total: number; page: number; limit: number }> {
    const { page, limit, skip } = paginate(query, 500);
    const qb = this.logRepo
      .createQueryBuilder('log')
      .where('log.gatewayId = :gatewayId', { gatewayId })
      .andWhere('log.organizationId = :organizationId', { organizationId });

    if (query.routeId) qb.andWhere('log.routeId = :routeId', { routeId: query.routeId });
    if (query.consumerId) qb.andWhere('log.consumerId = :consumerId', { consumerId: query.consumerId });
    if (query.statusCode) qb.andWhere('log.statusCode = :statusCode', { statusCode: query.statusCode });
    if (query.since) qb.andWhere('log.timestamp >= :since', { since: new Date(query.since) });
    if (query.until) qb.andWhere('log.timestamp <= :until', { until: new Date(query.until) });

    qb.skip(skip).take(limit).orderBy('log.timestamp', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { data: items, total, page, limit };
  }

  // ==================== GATEWAY EXECUTION ENGINE ====================

  async executeRequest(
    gatewayId: string,
    request: {
      method: string;
      path: string;
      headers: Record<string, any>;
      body?: any;
      query?: Record<string, any>;
      ip?: string;
      userAgent?: string;
    },
  ): Promise<{
    matchedRoute: ApiRouteEntity | null;
    appliedPolicies: ApiPolicyEntity[];
    transformedRequest: any;
    upstream: Record<string, any>;
  }> {
    const gateway = await this.gatewayRepo.findOne({ where: { id: gatewayId } });
    if (!gateway) throw new NotFoundException('Gateway not found');

    if (gateway.status !== GatewayStatus.ACTIVE) {
      throw new BadRequestException(`Gateway is ${gateway.status}`);
    }

    // Match route
    const routes = await this.routeRepo.find({
      where: { gatewayId, isActive: true, deletedAt: null },
      order: { priority: 'DESC' },
    });

    let matchedRoute: ApiRouteEntity | null = null;
    for (const route of routes) {
      if (this.matchRoute(route, request.method, request.path)) {
        matchedRoute = route;
        break;
      }
    }

    // Get applicable policies
    const gatewayPolicies = await this.getPolicies(gateway.organizationId, gatewayId);
    const routePolicies = matchedRoute ? await this.getPolicies(gateway.organizationId, gatewayId, matchedRoute.id) : [];
    const allPolicies = [...gatewayPolicies, ...routePolicies].sort((a, b) => b.priority - a.priority);

    // Apply policies (simplified - in production would do actual transformation/validation)
    const appliedPolicies = allPolicies.filter(p => this.evaluateConditions(p.conditions, request));

    return {
      matchedRoute,
      appliedPolicies,
      transformedRequest: request,
      upstream: matchedRoute?.upstream || {},
    };
  }

  private matchRoute(route: ApiRouteEntity, method: string, path: string): boolean {
    if (!route.methods.includes(method.toUpperCase())) return false;

    const matching = route.matching || { type: 'prefix' };
    const routePath = route.path;

    switch (matching.type) {
      case 'exact':
        return path === routePath;
      case 'prefix':
        return path.startsWith(routePath);
      case 'regex':
        try {
          const regex = new RegExp(routePath);
          return regex.test(path);
        } catch {
          return false;
        }
      case 'glob':
        const globPattern = routePath.replace(/\*/g, '.*').replace(/\?/g, '.');
        try {
          return new RegExp(`^${globPattern}$`).test(path);
        } catch {
          return false;
        }
      default:
        return path.startsWith(routePath);
    }
  }

  private evaluateConditions(conditions: Record<string, any>, request: any): boolean {
    if (!conditions || Object.keys(conditions).length === 0) return true;

    // Simplified condition evaluation
    for (const [key, value] of Object.entries(conditions)) {
      switch (key) {
        case 'methods':
          if (Array.isArray(value) && !value.includes(request.method.toUpperCase())) return false;
          break;
        case 'paths':
          if (Array.isArray(value)) {
            const matched = value.some((pattern: string) => {
              try {
                return new RegExp(pattern).test(request.path);
              } catch {
                return false;
              }
            });
            if (!matched) return false;
          }
          break;
        case 'ips':
          if (Array.isArray(value) && request.ip && !value.includes(request.ip)) return false;
          break;
        case 'headers':
          if (typeof value === 'object') {
            for (const [headerName, headerValue] of Object.entries(value)) {
              if (request.headers[headerName.toLowerCase()] !== headerValue) return false;
            }
          }
          break;
      }
    }
    return true;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateHourlyAnalytics(): Promise<void> {
    this.logger.log('Aggregating hourly analytics...');
    // Implementation would aggregate logs into analytics
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily analytics...');
    // Implementation would aggregate hourly into daily
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldLogs(): Promise<void> {
    const retentionDays = 90;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    await this.logRepo
      .createQueryBuilder()
      .delete()
      .from(ApiLogEntity)
      .where('timestamp < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log(`Cleaned up logs older than ${retentionDays} days`);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkGatewayHealth(): Promise<void> {
    // Health check for gateways
    const gateways = await this.gatewayRepo.find({
      where: { status: GatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      // Check if gateway has been receiving requests
      const recentLogs = await this.logRepo.count({
        where: {
          gatewayId: gateway.id,
          timestamp: MoreThanOrEqual(new Date(Date.now() - 5 * 60 * 1000)),
        },
      });

      if (recentLogs === 0) {
        this.logger.warn(`Gateway ${gateway.id} has no recent traffic`);
        this.eventEmitter.emit('api_gateway.no_traffic', { gatewayId: gateway.id });
      }
    }
  }
}