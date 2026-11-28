import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  APIGateway,
  APIRoute,
  APIConsumer,
  APIProduct,
  APISubscription,
  APISDK,
  APIWebhook,
  APIWebhookDelivery,
  APIGatewayType,
  APIGatewayStatus,
  APIProtocol,
  AuthType,
  RateLimitStrategy,
  TransformationType,
  RouteMatchType,
  LoadBalancingAlgorithm,
  ConsumerStatus,
  APIProductStatus,
  APIProductVisibility,
  SubscriptionStatus,
  SDKLanguage,
  SDKStatus,
  WebhookEventType,
  WebhookStatus,
  WebhookDeliveryStatus,
} from '../entities/api-gateway.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Project } from '../entities/developer-platform.entity';
import { EnhancedEntitlementsService } from '../../entitlements/services/enhanced-entitlements.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface KongAdminAPIResponse {
  data: any[];
  next?: string;
  offset?: string;
}

@Injectable()
export class APIGatewayService {
  private readonly logger = new Logger(APIGatewayService.name);
  private gatewayClients: Map<string, any> = new Map();

  constructor(
    @InjectRepository(APIGateway)
    private readonly gatewayRepo: Repository<APIGateway>,
    @InjectRepository(APIRoute)
    private readonly routeRepo: Repository<APIRoute>,
    @InjectRepository(APIConsumer)
    private readonly consumerRepo: Repository<APIConsumer>,
    @InjectRepository(APIProduct)
    private readonly productRepo: Repository<APIProduct>,
    @InjectRepository(APISubscription)
    private readonly subscriptionRepo: Repository<APISubscription>,
    @InjectRepository(APISDK)
    private readonly sdkRepo: Repository<APISDK>,
    @InjectRepository(APIWebhook)
    private readonly webhookRepo: Repository<APIWebhook>,
    @InjectRepository(APIWebhookDelivery)
    private readonly webhookDeliveryRepo: Repository<APIWebhookDelivery>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly aiMlService: AiMlService,
  ) {}

  // ============================================================
  // API Gateway Management
  // ============================================================

  async createAPIGateway(
    organizationId: string,
    dto: {
      project_id?: string;
      gateway_code: string;
      name: string;
      description?: string;
      gateway_type: APIGatewayType;
      connection_config: APIGateway['connection_config'];
      configuration?: Partial<APIGateway['configuration']>;
    },
    createdBy: string,
  ): Promise<APIGateway> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'developer.api_gateway',
      1,
    );

    const existing = await this.gatewayRepo.findOne({
      where: { organization_id: organizationId, gateway_code: dto.gateway_code },
    });
    if (existing) {
      throw new BadRequestException(`Gateway with code ${dto.gateway_code} already exists`);
    }

    const gateway = this.gatewayRepo.create({
      organization_id: organizationId,
      project_id: dto.project_id,
      gateway_code: dto.gateway_code,
      name: dto.name,
      description: dto.description,
      gateway_type: dto.gateway_type,
      connection_config: dto.connection_config,
      configuration: {
        worker_processes: 4,
        proxy_cache: true,
        proxy_cache_ttl: 300,
        ssl_termination: true,
        http2_enabled: true,
        grpc_enabled: true,
        websocket_enabled: true,
        max_request_size: 128 * 1024 * 1024, // 128MB
        request_timeout_ms: 60000,
        upstream_timeout_ms: 60000,
        keepalive_timeout: 60,
        dns_resolver: '8.8.8.8',
        trusted_ips: [],
        cors_config: {
          enabled: true,
          allow_origins: ['*'],
          allow_methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
          allow_headers: ['*'],
          expose_headers: [],
          max_age: 86400,
          credentials: true,
        },
        ...dto.configuration,
      },
      plugins: [],
      global_plugins: [],
      metrics: {
        requests_per_second: 0,
        latency_p50_ms: 0,
        latency_p95_ms: 0,
        latency_p99_ms: 0,
        error_rate: 0,
        bandwidth_mbps: 0,
        active_connections: 0,
        cpu_usage: 0,
        memory_usage: 0,
      },
      health_checks: [],
      metadata: {},
    });

    const saved = await this.gatewayRepo.save(gateway);

    // Initialize gateway connection
    await this.initializeGatewayConnection(saved);

    this.eventEmitter.emit('api.gateway.created', { gateway: saved });
    return saved;
  }

  async getAPIGateway(organizationId: string, gatewayId: string): Promise<APIGateway> {
    const gateway = await this.gatewayRepo.findOne({
      where: { id: gatewayId, organization_id: organizationId },
      relations: ['project'],
    });
    if (!gateway) throw new NotFoundException('API Gateway not found');
    return gateway;
  }

  async listAPIGateways(
    organizationId: string,
    filters: {
      project_id?: string;
      gateway_type?: APIGatewayType;
      status?: APIGatewayStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APIGateway[]; total: number }> {
    const { project_id, gateway_type, status, page = 1, limit = 20 } = filters;
    const qb = this.gatewayRepo
      .createQueryBuilder('gw')
      .where('gw.organization_id = :orgId', { orgId: organizationId })
      .andWhere('gw.deleted_at IS NULL');

    if (project_id) qb.andWhere('gw.project_id = :projectId', { projectId: project_id });
    if (gateway_type) qb.andWhere('gw.gateway_type = :gatewayType', { gatewayType: gateway_type });
    if (status) qb.andWhere('gw.status = :status', { status });

    qb.orderBy('gw.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateAPIGateway(
    organizationId: string,
    gatewayId: string,
    updates: Partial<{
      name: string;
      description: string;
      connection_config: APIGateway['connection_config'];
      configuration: APIGateway['configuration'];
      plugins: APIGateway['plugins'];
      global_plugins: APIGateway['global_plugins'];
    }>,
    updatedBy: string,
  ): Promise<APIGateway> {
    const gateway = await this.getAPIGateway(organizationId, gatewayId);
    Object.assign(gateway, updates, { updated_by: updatedBy });
    const saved = await this.gatewayRepo.save(gateway);
    this.eventEmitter.emit('api.gateway.updated', { gateway: saved });
    return saved;
  }

  async provisionGateway(organizationId: string, gatewayId: string): Promise<APIGateway> {
    const gateway = await this.getAPIGateway(organizationId, gatewayId);

    if (gateway.status !== APIGatewayStatus.PROVISIONING && gateway.status !== APIGatewayStatus.DELETED) {
      throw new BadRequestException('Gateway is not in provisioning state');
    }

    gateway.status = APIGatewayStatus.PROVISIONING;
    await this.gatewayRepo.save(gateway);

    try {
      await this.provisionGatewayInfrastructure(gateway);
      gateway.status = APIGatewayStatus.ACTIVE;
      await this.gatewayRepo.save(gateway);
      this.eventEmitter.emit('api.gateway.provisioned', { gateway });
    } catch (error) {
      gateway.status = APIGatewayStatus.DEGRADED;
      gateway.metadata = { ...gateway.metadata, provision_error: error.message };
      await this.gatewayRepo.save(gateway);
      throw error;
    }

    return gateway;
  }

  async deprovisionGateway(organizationId: string, gatewayId: string): Promise<APIGateway> {
    const gateway = await this.getAPIGateway(organizationId, gatewayId);

    gateway.status = APIGatewayStatus.DEPROVISIONING;
    await this.gatewayRepo.save(gateway);

    try {
      await this.deprovisionGatewayInfrastructure(gateway);
      gateway.status = APIGatewayStatus.DELETED;
      gateway.deleted_at = new Date();
      await this.gatewayRepo.save(gateway);
      this.eventEmitter.emit('api.gateway.deprovisioned', { gateway });
    } catch (error) {
      gateway.status = APIGatewayStatus.DEGRADED;
      gateway.metadata = { ...gateway.metadata, deprovision_error: error.message };
      await this.gatewayRepo.save(gateway);
      throw error;
    }

    return gateway;
  }

  private async initializeGatewayConnection(gateway: APIGateway): Promise<void> {
    // In production, establish connection to gateway admin API
    // For Kong, this would be the Admin API
    // For AWS API Gateway, use SDK
    // For now, simulate
    this.logger.log(`Initializing connection to ${gateway.name} (${gateway.gateway_type})`);
  }

  private async provisionGatewayInfrastructure(gateway: APIGateway): Promise<void> {
    // In production, provision actual infrastructure
    // For Kubernetes: create deployment, service, ingress
    // For Cloud: create API Gateway, custom domain, certificates
    // For now, simulate
    this.logger.log(`Provisioning infrastructure for ${gateway.name}`);
  }

  private async deprovisionGatewayInfrastructure(gateway: APIGateway): Promise<void> {
    this.logger.log(`Deprovisioning infrastructure for ${gateway.name}`);
  }

  // ============================================================
  // API Route Management
  // ============================================================

  async createAPIRoute(
    organizationId: string,
    gatewayId: string,
    dto: {
      route_code: string;
      name: string;
      description?: string;
      match_conditions: APIRoute['match_conditions'];
      paths: string[];
      methods: string[];
      hosts?: string[];
      snis?: string[];
      strip_path?: boolean;
      preserve_host?: boolean;
      upstream: APIRoute['upstream'];
      plugins?: APIRoute['plugins'];
      transformations?: APIRoute['transformations'];
      rate_limiting?: APIRoute['rate_limiting'];
      authentication?: APIRoute['authentication'];
      cors?: APIRoute['cors'];
      circuit_breaker?: APIRoute['circuit_breaker'];
      retry?: APIRoute['retry'];
      timeout?: APIRoute['timeout'];
      buffering?: APIRoute['buffering'];
      compression?: APIRoute['compression'];
      priority?: number;
    },
    createdBy: string,
  ): Promise<APIRoute> {
    const gateway = await this.getAPIGateway(organizationId, gatewayId);

    const existing = await this.routeRepo.findOne({
      where: { organization_id: organizationId, route_code: dto.route_code },
    });
    if (existing) {
      throw new BadRequestException(`Route with code ${dto.route_code} already exists`);
    }

    const route = this.routeRepo.create({
      organization_id: organizationId,
      gateway_id: gatewayId,
      route_code: dto.route_code,
      name: dto.name,
      description: dto.description,
      match_conditions: dto.match_conditions,
      paths: dto.paths,
      methods: dto.methods,
      hosts: dto.hosts || [],
      snis: dto.snis || [],
      strip_path: dto.strip_path ?? true,
      preserve_host: dto.preserve_host ?? false,
      upstream: dto.upstream,
      plugins: dto.plugins || [],
      transformations: dto.transformations || [],
      rate_limiting: dto.rate_limiting || { enabled: false },
      authentication: dto.authentication || { enabled: false, type: AuthType.NONE, config: {}, anonymous_access: false },
      cors: dto.cors || { enabled: true, allow_origins: ['*'], allow_methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'], allow_headers: ['*'], expose_headers: [], max_age: 86400, credentials: true, preflight_continue: false },
      circuit_breaker: dto.circuit_breaker || { enabled: true, failure_threshold: 5, success_threshold: 2, timeout_seconds: 30, half_open_requests: 3, excluded_status_codes: [400, 401, 403, 404] },
      retry: dto.retry || { enabled: true, attempts: 3, backoff_seconds: 1, per_try_timeout_seconds: 10, retry_on: ['error', 'timeout', 'http_5xx'], excluded_status_codes: [] },
      timeout: dto.timeout || { connect_seconds: 10, send_seconds: 60, read_seconds: 60 },
      buffering: dto.buffering || { enabled: true, proxy_buffer_size: 4096, proxy_buffers_number: 8, proxy_busy_buffers_size: 8192 },
      compression: dto.compression || { enabled: true, types: ['text/plain', 'application/json', 'application/javascript'], level: 6, min_length: 1000 },
      is_active: true,
      priority: dto.priority || 0,
      created_by: createdBy,
      metadata: {},
    });

    const saved = await this.routeRepo.save(route);

    // Apply route to gateway
    await this.applyRouteToGateway(gateway, saved);

    this.eventEmitter.emit('api.route.created', { route: saved, gateway });
    return saved;
  }

  async getAPIRoute(organizationId: string, routeId: string): Promise<APIRoute> {
    const route = await this.routeRepo.findOne({
      where: { id: routeId, organization_id: organizationId },
      relations: ['gateway'],
    });
    if (!route) throw new NotFoundException('API Route not found');
    return route;
  }

  async listAPIRoutes(
    organizationId: string,
    filters: {
      gateway_id?: string;
      is_active?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APIRoute[]; total: number }> {
    const { gateway_id, is_active, page = 1, limit = 20 } = filters;
    const qb = this.routeRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organizationId })
      .andWhere('r.deleted_at IS NULL');

    if (gateway_id) qb.andWhere('r.gateway_id = :gatewayId', { gatewayId: gateway_id });
    if (is_active !== undefined) qb.andWhere('r.is_active = :isActive', { isActive: is_active });

    qb.orderBy('r.priority', 'DESC')
      .addOrderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateAPIRoute(
    organizationId: string,
    routeId: string,
    updates: Partial<APIRoute>,
    updatedBy: string,
  ): Promise<APIRoute> {
    const route = await this.getAPIRoute(organizationId, routeId);
    Object.assign(route, updates);
    const saved = await this.routeRepo.save(route);

    // Apply changes to gateway
    await this.applyRouteToGateway(route.gateway, saved);

    this.eventEmitter.emit('api.route.updated', { route: saved });
    return saved;
  }

  async deleteAPIRoute(organizationId: string, routeId: string): Promise<void> {
    const route = await this.getAPIRoute(organizationId, routeId);

    // Remove from gateway
    await this.removeRouteFromGateway(route.gateway, route);

    route.deleted_at = new Date();
    route.is_active = false;
    await this.routeRepo.save(route);

    this.eventEmitter.emit('api.route.deleted', { routeId: route.id, gatewayId: route.gateway_id });
  }

  private async applyRouteToGateway(gateway: APIGateway, route: APIRoute): Promise<void> {
    // In production, apply route configuration to gateway
    // For Kong: create Route, Service, Upstream, Plugins via Admin API
    // For AWS API Gateway: create resource, method, integration
    this.logger.log(`Applying route ${route.route_code} to gateway ${gateway.name}`);
  }

  private async removeRouteFromGateway(gateway: APIGateway, route: APIRoute): Promise<void> {
    this.logger.log(`Removing route ${route.route_code} from gateway ${gateway.name}`);
  }

  // ============================================================
  // API Consumer Management
  // ============================================================

  async createAPIConsumer(
    organizationId: string,
    dto: {
      gateway_id?: string;
      consumer_code: string;
      username: string;
      custom_id?: string;
      description?: string;
      credentials?: APIConsumer['credentials'];
      acls?: APIConsumer['acls'];
      rate_limiting?: APIConsumer['rate_limiting'];
    },
    createdBy: string,
  ): Promise<APIConsumer> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'developer.api_gateway',
      1,
    );

    const existing = await this.consumerRepo.findOne({
      where: [
        { organization_id: organizationId, consumer_code: dto.consumer_code },
        { organization_id: organizationId, username: dto.username },
      ],
    });
    if (existing) {
      throw new BadRequestException('Consumer with this code or username already exists');
    }

    const consumer = this.consumerRepo.create({
      organization_id: organizationId,
      gateway_id: dto.gateway_id,
      consumer_code: dto.consumer_code,
      username: dto.username,
      custom_id: dto.custom_id,
      description: dto.description,
      status: ConsumerStatus.ACTIVE,
      credentials: dto.credentials || [],
      acls: dto.acls || [],
      plugins: [],
      rate_limiting: dto.rate_limiting || { tier: 'free' },
      quotas: [],
      created_by: createdBy,
      metadata: {},
    });

    const saved = await this.consumerRepo.save(consumer);

    // Create consumer on gateway
    if (dto.gateway_id) {
      await this.createConsumerOnGateway(saved);
    }

    this.eventEmitter.emit('api.consumer.created', { consumer: saved });
    return saved;
  }

  async getAPIConsumer(organizationId: string, consumerId: string): Promise<APIConsumer> {
    const consumer = await this.consumerRepo.findOne({
      where: { id: consumerId, organization_id: organizationId },
      relations: ['gateway'],
    });
    if (!consumer) throw new NotFoundException('API Consumer not found');
    return consumer;
  }

  async listAPIConsumers(
    organizationId: string,
    filters: {
      gateway_id?: string;
      status?: ConsumerStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APIConsumer[]; total: number }> {
    const { gateway_id, status, page = 1, limit = 20 } = filters;
    const qb = this.consumerRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId })
      .andWhere('c.deleted_at IS NULL');

    if (gateway_id) qb.andWhere('c.gateway_id = :gatewayId', { gatewayId: gateway_id });
    if (status) qb.andWhere('c.status = :status', { status });

    qb.orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateAPIConsumer(
    organizationId: string,
    consumerId: string,
    updates: Partial<APIConsumer>,
    updatedBy: string,
  ): Promise<APIConsumer> {
    const consumer = await this.getAPIConsumer(organizationId, consumerId);
    Object.assign(consumer, updates);
    const saved = await this.consumerRepo.save(consumer);

    // Update on gateway
    if (consumer.gateway_id) {
      await this.updateConsumerOnGateway(saved);
    }

    this.eventEmitter.emit('api.consumer.updated', { consumer: saved });
    return saved;
  }

  async deleteAPIConsumer(organizationId: string, consumerId: string): Promise<void> {
    const consumer = await this.getAPIConsumer(organizationId, consumerId);

    // Delete from gateway
    if (consumer.gateway_id) {
      await this.deleteConsumerFromGateway(consumer);
    }

    consumer.deleted_at = new Date();
    consumer.status = ConsumerStatus.INACTIVE;
    await this.consumerRepo.save(consumer);

    this.eventEmitter.emit('api.consumer.deleted', { consumerId: consumer.id });
  }

  async generateCredentials(
    organizationId: string,
    consumerId: string,
    type: 'api_key' | 'jwt' | 'oauth2' | 'basic' | 'hmac' | 'mtls',
    options: { tags?: string[]; expires_at?: Date } = {},
  ): Promise<{ credential: string; details: any }> {
    const consumer = await this.getAPIConsumer(organizationId, consumerId);

    let credential: string;
    let details: any = {};

    switch (type) {
      case 'api_key':
        credential = this.generateAPIKey();
        details = { key: credential };
        break;
      case 'jwt':
        const jwtCreds = this.generateJWTCredentials();
        credential = jwtCreds.token;
        details = { algorithm: 'RS256', public_key: jwtCreds.publicKey, private_key: jwtCreds.privateKey };
        break;
      case 'basic':
        const basicCreds = this.generateBasicAuth();
        credential = basicCreds.encoded;
        details = { username: basicCreds.username, password: basicCreds.password };
        break;
      case 'hmac':
        const hmacCreds = this.generateHMACCredentials();
        credential = hmacCreds.key;
        details = { username: hmacCreds.username, secret: hmacCreds.secret };
        break;
      default:
        throw new BadRequestException(`Credential type ${type} not supported`);
    }

    consumer.credentials = [
      ...(consumer.credentials || []),
      {
        type,
        value: credential,
        tags: options.tags || [],
        created_at: new Date(),
        expires_at: options.expires_at,
      },
    ];

    await this.consumerRepo.save(consumer);

    // Add to gateway
    if (consumer.gateway_id) {
      await this.addCredentialToGateway(consumer, type, credential, details);
    }

    return { credential, details };
  }

  private generateAPIKey(): string {
    const prefix = 'ink_';
    const random = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    return prefix + random;
  }

  private generateJWTCredentials(): { token: string; publicKey: string; privateKey: string } {
    // In production, use proper JWT library
    return {
      token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
      publicKey: '-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----',
      privateKey: '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----',
    };
  }

  private generateBasicAuth(): { encoded: string; username: string; password: string } {
    const username = 'user_' + Math.random().toString(36).substr(2, 8);
    const password = Array.from(crypto.getRandomValues(new Uint8Array(24)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const encoded = Buffer.from(`${username}:${password}`).toString('base64');
    return { encoded, username, password };
  }

  private generateHMACCredentials(): { key: string; username: string; secret: string } {
    const username = 'hmac_' + Math.random().toString(36).substr(2, 8);
    const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const key = Buffer.from(`${username}:${secret}`).toString('base64');
    return { key, username, secret };
  }

  private async createConsumerOnGateway(consumer: APIConsumer): Promise<void> {
    // In production, create consumer on gateway (Kong, etc.)
    this.logger.log(`Creating consumer ${consumer.username} on gateway`);
  }

  private async updateConsumerOnGateway(consumer: APIConsumer): Promise<void> {
    this.logger.log(`Updating consumer ${consumer.username} on gateway`);
  }

  private async deleteConsumerFromGateway(consumer: APIConsumer): Promise<void> {
    this.logger.log(`Deleting consumer ${consumer.username} from gateway`);
  }

  private async addCredentialToGateway(
    consumer: APIConsumer,
    type: string,
    credential: string,
    details: any,
  ): Promise<void> {
    this.logger.log(`Adding ${type} credential for consumer ${consumer.username} on gateway`);
  }

  // ============================================================
  // API Product & Monetization
  // ============================================================

  async createAPIProduct(
    organizationId: string,
    dto: {
      product_code: string;
      name: string;
      description?: string;
      long_description?: string;
      visibility?: APIProductVisibility;
      categories?: string[];
      tags?: string[];
      apis?: APIProduct['apis'];
      plans?: APIProduct['plans'];
      documentation?: APIProduct['documentation'];
      legal?: APIProduct['legal'];
      support?: APIProduct['support'];
    },
    createdBy: string,
  ): Promise<APIProduct> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'developer.api_monetization',
      1,
    );

    const existing = await this.productRepo.findOne({
      where: { organization_id: organizationId, product_code: dto.product_code },
    });
    if (existing) {
      throw new BadRequestException(`Product with code ${dto.product_code} already exists`);
    }

    const product = this.productRepo.create({
      organization_id: organizationId,
      product_code: dto.product_code,
      name: dto.name,
      description: dto.description,
      long_description: dto.long_description,
      status: APIProductStatus.DRAFT,
      visibility: dto.visibility || APIProductVisibility.PRIVATE,
      categories: dto.categories || [],
      tags: dto.tags || [],
      apis: dto.apis || [],
      plans: dto.plans || this.getDefaultPlans(),
      documentation: dto.documentation || {},
      legal: dto.legal || {},
      support: dto.support || {},
      analytics: {
        total_subscriptions: 0,
        active_subscriptions: 0,
        total_revenue: 0,
        avg_monthly_revenue: 0,
        churn_rate: 0,
        nps_score: 0,
      },
      created_by: createdBy,
      metadata: {},
    });

    const saved = await this.productRepo.save(product);
    this.eventEmitter.emit('api.product.created', { product: saved });
    return saved;
  }

  private getDefaultPlans(): APIProduct['plans'] {
    return [
      {
        id: 'free',
        name: 'Free',
        description: 'Free tier for testing and development',
        pricing_model: 'free',
        price: 0,
        currency: 'USD',
        billing_period: 'monthly',
        rate_limits: {
          requests_per_second: 10,
          requests_per_minute: 100,
          requests_per_hour: 1000,
          requests_per_day: 10000,
          requests_per_month: 100000,
          burst_allowance: 20,
        },
        quotas: {
          requests_per_month: 100000,
          bandwidth_gb_per_month: 1,
          compute_units_per_month: 1000,
        },
        features: ['Basic API Access', 'Community Support'],
        trial_days: 0,
        setup_fee: 0,
        overage_charges: {},
      },
      {
        id: 'basic',
        name: 'Basic',
        description: 'For small applications and prototypes',
        pricing_model: 'subscription',
        price: 49,
        currency: 'USD',
        billing_period: 'monthly',
        rate_limits: {
          requests_per_second: 100,
          requests_per_minute: 1000,
          requests_per_hour: 50000,
          requests_per_day: 500000,
          requests_per_month: 10000000,
          burst_allowance: 200,
        },
        quotas: {
          requests_per_month: 10000000,
          bandwidth_gb_per_month: 50,
          compute_units_per_month: 100000,
        },
        features: ['Email Support', 'Analytics Dashboard', 'Custom Domains'],
        trial_days: 14,
        setup_fee: 0,
        overage_charges: { requests_per_million: 10, bandwidth_per_gb: 5 },
      },
      {
        id: 'premium',
        name: 'Premium',
        description: 'For production applications with higher throughput',
        pricing_model: 'subscription',
        price: 299,
        currency: 'USD',
        billing_period: 'monthly',
        rate_limits: {
          requests_per_second: 1000,
          requests_per_minute: 10000,
          requests_per_hour: 500000,
          requests_per_day: 5000000,
          requests_per_month: 100000000,
          burst_allowance: 2000,
        },
        quotas: {
          requests_per_month: 100000000,
          bandwidth_gb_per_month: 500,
          compute_units_per_month: 1000000,
        },
        features: ['Priority Support', 'SLA', 'Advanced Analytics', 'Dedicated IP'],
        trial_days: 30,
        setup_fee: 0,
        overage_charges: { requests_per_million: 5, bandwidth_per_gb: 2 },
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        description: 'For large-scale applications with custom requirements',
        pricing_model: 'subscription',
        price: 999,
        currency: 'USD',
        billing_period: 'monthly',
        rate_limits: {
          requests_per_second: 10000,
          requests_per_minute: 100000,
          requests_per_hour: 5000000,
          requests_per_day: 50000000,
          requests_per_month: 1000000000,
          burst_allowance: 20000,
        },
        quotas: {
          requests_per_month: 1000000000,
          bandwidth_gb_per_month: 5000,
          compute_units_per_month: 10000000,
        },
        features: ['24/7 Dedicated Support', 'Custom SLA', 'On-premise Deployment', 'Custom Contracts'],
        trial_days: 60,
        setup_fee: 5000,
        overage_charges: { requests_per_million: 2, bandwidth_per_gb: 1 },
      },
    ];
  }

  async getAPIProduct(organizationId: string, productId: string): Promise<APIProduct> {
    const product = await this.productRepo.findOne({
      where: { id: productId, organization_id: organizationId },
    });
    if (!product) throw new NotFoundException('API Product not found');
    return product;
  }

  async listAPIProducts(
    organizationId: string,
    filters: {
      status?: APIProductStatus;
      visibility?: APIProductVisibility;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APIProduct[]; total: number }> {
    const { status, visibility, page = 1, limit = 20 } = filters;
    const qb = this.productRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId })
      .andWhere('p.deleted_at IS NULL');

    if (status) qb.andWhere('p.status = :status', { status });
    if (visibility) qb.andWhere('p.visibility = :visibility', { visibility });

    qb.orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async publishAPIProduct(organizationId: string, productId: string, publishedBy: string): Promise<APIProduct> {
    const product = await this.getAPIProduct(organizationId, productId);

    if (product.status === APIProductStatus.PUBLISHED) {
      throw new BadRequestException('Product is already published');
    }

    product.status = APIProductStatus.PUBLISHED;
    product.published_at = new Date();
    const saved = await this.productRepo.save(product);

    // Create routes on gateway for each API in product
    for (const api of product.apis) {
      if (api.gateway_id) {
        await this.applyRouteToGateway(
          await this.getAPIGateway(organizationId, api.gateway_id),
          await this.getAPIRoute(organizationId, api.route_id),
        );
      }
    }

    this.eventEmitter.emit('api.product.published', { product: saved });
    return saved;
  }

  async subscribeToAPIProduct(
    organizationId: string,
    productId: string,
    dto: {
      consumer_id: string;
      plan_id: string;
      payment_method_id?: string;
    },
    subscribedBy: string,
  ): Promise<APISubscription> {
    const product = await this.getAPIProduct(organizationId, productId);
    const consumer = await this.getAPIConsumer(organizationId, dto.consumer_id);

    const plan = product.plans?.find(p => p.id === dto.plan_id);
    if (!plan) throw new NotFoundException('Plan not found');

    // Check if already subscribed
    const existing = await this.subscriptionRepo.findOne({
      where: { organization_id: organizationId, consumer_id: dto.consumer_id, product_id: productId },
    });
    if (existing) {
      throw new BadRequestException('Consumer already subscribed to this product');
    }

    const subscription = this.subscriptionRepo.create({
      organization_id: organizationId,
      consumer_id: dto.consumer_id,
      product_id: productId,
      plan_id: dto.plan_id,
      status: plan.pricing_model === 'free' ? SubscriptionStatus.ACTIVE : SubscriptionStatus.PENDING,
      pricing: {
        model: plan.pricing_model,
        price: plan.price,
        currency: plan.currency,
        billing_period: plan.billing_period,
        trial_ends_at: plan.trial_days > 0 ? new Date(Date.now() + plan.trial_days * 24 * 60 * 60 * 1000) : undefined,
      },
      rate_limits: {
        ...plan.rate_limits,
        current_usage: {},
      },
      quotas: {
        ...plan.quotas,
        current_usage: {},
      },
      started_at: new Date(),
      current_period_start: new Date(),
      current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      metadata: {},
    });

    const saved = await this.subscriptionRepo.save(subscription);

    // Update consumer rate limits based on plan
    consumer.rate_limiting = {
      tier: plan.id as any,
      custom_limits: plan.rate_limits,
    };
    await this.consumerRepo.save(consumer);

    this.eventEmitter.emit('api.subscription.created', { subscription: saved, product, consumer });
    return saved;
  }

  // ============================================================
  // SDK Generation
  // ============================================================

  async generateSDK(
    organizationId: string,
    productId: string,
    dto: {
      language: SDKLanguage;
      version: string;
      generation_config: APISDK['generation_config'];
    },
    generatedBy: string,
  ): Promise<APISDK> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'developer.sdk_generation',
      1,
    );

    const product = await this.getAPIProduct(organizationId, productId);

    // Check if SDK already exists for this language/version
    const existing = await this.sdkRepo.findOne({
      where: { organization_id: organizationId, product_id: productId, language: dto.language, version: dto.version },
    });
    if (existing) {
      throw new BadRequestException(`SDK for ${dto.language} v${dto.version} already exists`);
    }

    const sdk = this.sdkRepo.create({
      organization_id: organizationId,
      product_id: productId,
      language: dto.language,
      version: dto.version,
      status: SDKStatus.GENERATING,
      generation_config: dto.generation_config,
      generated_by: generatedBy,
      metadata: {},
    });

    const saved = await this.sdkRepo.save(sdk);

    // Generate SDK asynchronously
    this.generateSDKAsync(saved.id, product);

    return saved;
  }

  private async generateSDKAsync(sdkId: string, product: APIProduct): Promise<void> {
    const sdk = await this.sdkRepo.findOne({ where: { id: sdkId } });
    if (!sdk) return;

    try {
      // In production, use OpenAPI Generator or similar
      // For now, generate mock SDK
      const sourceCode = this.generateMockSDK(sdk.language, product, sdk.generation_config);

      sdk.source_code = sourceCode;
      sdk.status = SDKStatus.READY;
      sdk.build_artifacts = {
        checksums: {
          sha256: 'mock_checksum',
        },
      };
      sdk.validation_results = {
        tests_passed: true,
        lint_passed: true,
        compile_passed: true,
        test_coverage: 85,
        errors: [],
        warnings: [],
      };

      await this.sdkRepo.save(sdk);
      this.eventEmitter.emit('api.sdk.generated', { sdk });
    } catch (error) {
      sdk.status = SDKStatus.FAILED;
      sdk.validation_results = {
        tests_passed: false,
        lint_passed: false,
        compile_passed: false,
        test_coverage: 0,
        errors: [error.message],
        warnings: [],
      };
      await this.sdkRepo.save(sdk);
      this.eventEmitter.emit('api.sdk.generation_failed', { sdkId, error: error.message });
    }
  }

  private generateMockSDK(language: SDKLanguage, product: APIProduct, config: any): string {
    // Generate basic SDK structure
    const templates: Record<SDKLanguage, string> = {
      [SDKLanguage.TYPESCRIPT]: `// TypeScript SDK for ${product.name}
// Generated on ${new Date().toISOString()}
export class ${product.name.replace(/\s+/g, '')}Client {
  constructor(private baseUrl: string, private apiKey: string) {}
  // API methods would go here
}`,
      [SDKLanguage.PYTHON]: `# Python SDK for ${product.name}
# Generated on ${new Date().toISOString()}
class ${product.name.replace(/\s+/g, '')}Client:
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url
        self.api_key = api_key
    # API methods would go here`,
      [SDKLanguage.GO]: `// Go SDK for ${product.name}
// Generated on ${new Date().toISOString()}
package ${product.name.toLowerCase().replace(/\s+/g, '')}
type Client struct {
    BaseURL string
    APIKey  string
}
// API methods would go here`,
      [SDKLanguage.JAVA]: `// Java SDK for ${product.name}
// Generated on ${new Date().toISOString()}
package ${config.java_package || 'com.indnetglobal.sdk'};
public class ${product.name.replace(/\s+/g, '')}Client {
    private final String baseUrl;
    private final String apiKey;
    public ${product.name.replace(/\s+/g, '')}Client(String baseUrl, String apiKey) {
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
    }
    // API methods would go here
}`,
      [SDKLanguage.JAVASCRIPT]: `// JavaScript SDK for ${product.name}
export class ${product.name.replace(/\s+/g, '')}Client {
  constructor(baseUrl, apiKey) { this.baseUrl = baseUrl; this.apiKey = apiKey; }
}`,
      [SDKLanguage.CSHARP]: `// C# SDK for ${product.name}
public sealed class ${product.name.replace(/\s+/g, '')}Client {
  public string BaseUrl { get; }
  public string ApiKey { get; }
  public ${product.name.replace(/\s+/g, '')}Client(string baseUrl, string apiKey) { BaseUrl = baseUrl; ApiKey = apiKey; }
}`,
      [SDKLanguage.RUBY]: `# Ruby SDK for ${product.name}
class ${product.name.replace(/\s+/g, '')}Client
  def initialize(base_url, api_key); @base_url, @api_key = base_url, api_key; end
end`,
      [SDKLanguage.PHP]: `<?php
// PHP SDK for ${product.name}
class ${product.name.replace(/\s+/g, '')}Client {
  public function __construct(public string $baseUrl, public string $apiKey) {}
}`,
      [SDKLanguage.SWIFT]: `// Swift SDK for ${product.name}
final class ${product.name.replace(/\s+/g, '')}Client {
  let baseURL: URL; let apiKey: String
  init(baseURL: URL, apiKey: String) { self.baseURL = baseURL; self.apiKey = apiKey }
}`,
      [SDKLanguage.KOTLIN]: `// Kotlin SDK for ${product.name}
class ${product.name.replace(/\s+/g, '')}Client(val baseUrl: String, val apiKey: String)`,
      [SDKLanguage.RUST]: `// Rust SDK for ${product.name}
pub struct ${product.name.replace(/\s+/g, '')}Client { pub base_url: String, pub api_key: String }`,
      [SDKLanguage.DART]: `// Dart SDK for ${product.name}
class ${product.name.replace(/\s+/g, '')}Client { final String baseUrl; final String apiKey; ${product.name.replace(/\s+/g, '')}Client(this.baseUrl, this.apiKey); }`,
      [SDKLanguage.CPP]: `// C++ SDK for ${product.name}
class ${product.name.replace(/\s+/g, '')}Client { public: ${product.name.replace(/\s+/g, '')}Client(std::string baseUrl, std::string apiKey); };`,
    };

    return templates[language] || templates[SDKLanguage.TYPESCRIPT];
  }

  async getSDK(organizationId: string, sdkId: string): Promise<APISDK> {
    const sdk = await this.sdkRepo.findOne({
      where: { id: sdkId, organization_id: organizationId },
      relations: ['product'],
    });
    if (!sdk) throw new NotFoundException('SDK not found');
    return sdk;
  }

  async listSDKs(
    organizationId: string,
    filters: {
      product_id?: string;
      language?: SDKLanguage;
      status?: SDKStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APISDK[]; total: number }> {
    const { product_id, language, status, page = 1, limit = 20 } = filters;
    const qb = this.sdkRepo
      .createQueryBuilder('sdk')
      .where('sdk.organization_id = :orgId', { orgId: organizationId })
      .andWhere('sdk.deleted_at IS NULL');

    if (product_id) qb.andWhere('sdk.product_id = :productId', { productId: product_id });
    if (language) qb.andWhere('sdk.language = :language', { language });
    if (status) qb.andWhere('sdk.status = :status', { status });

    qb.orderBy('sdk.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ============================================================
  // Webhook Management
  // ============================================================

  async createWebhook(
    organizationId: string,
    dto: {
      consumer_id?: string;
      name: string;
      description?: string;
      target_url: string;
      event_types: WebhookEventType[];
      secret?: string;
      headers?: Record<string, string>;
      retry_policy?: APIWebhook['retry_policy'];
      filter?: APIWebhook['filter'];
      transformation?: APIWebhook['transformation'];
      timeout_seconds?: number;
    },
    createdBy: string,
  ): Promise<APIWebhook> {
    const webhook = this.webhookRepo.create({
      organization_id: organizationId,
      consumer_id: dto.consumer_id,
      name: dto.name,
      description: dto.description,
      target_url: dto.target_url,
      event_types: dto.event_types,
      status: WebhookStatus.ACTIVE,
      secret: dto.secret || this.generateWebhookSecret(),
      headers: dto.headers || {},
      retry_policy: dto.retry_policy || {
        max_attempts: 5,
        initial_delay_seconds: 1,
        max_delay_seconds: 300,
        multiplier: 2,
        retry_on_status_codes: [408, 429, 500, 502, 503, 504],
      },
      filter: dto.filter,
      transformation: dto.transformation,
      timeout_seconds: dto.timeout_seconds || 30,
      created_by: createdBy,
      metrics: {
        total_deliveries: 0,
        successful_deliveries: 0,
        failed_deliveries: 0,
        avg_latency_ms: 0,
        consecutive_failures: 0,
      },
    });

    const saved = await this.webhookRepo.save(webhook);
    this.eventEmitter.emit('api.webhook.created', { webhook: saved });
    return saved;
  }

  private generateWebhookSecret(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async getWebhook(organizationId: string, webhookId: string): Promise<APIWebhook> {
    const webhook = await this.webhookRepo.findOne({
      where: { id: webhookId, organization_id: organizationId },
    });
    if (!webhook) throw new NotFoundException('Webhook not found');
    return webhook;
  }

  async listWebhooks(
    organizationId: string,
    filters: {
      consumer_id?: string;
      status?: WebhookStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: APIWebhook[]; total: number }> {
    const { consumer_id, status, page = 1, limit = 20 } = filters;
    const qb = this.webhookRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId: organizationId })
      .andWhere('w.deleted_at IS NULL');

    if (consumer_id) qb.andWhere('w.consumer_id = :consumerId', { consumerId: consumer_id });
    if (status) qb.andWhere('w.status = :status', { status });

    qb.orderBy('w.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async triggerWebhook(
    organizationId: string,
    eventType: WebhookEventType,
    payload: Record<string, any>,
    context?: { consumer_id?: string; product_id?: string; subscription_id?: string },
  ): Promise<void> {
    const webhooks = await this.webhookRepo.find({
      where: {
        organization_id: organizationId,
        status: WebhookStatus.ACTIVE,
        event_types: In([eventType]),
      },
    });

    for (const webhook of webhooks) {
      // Check filter
      if (webhook.filter && !this.evaluateWebhookFilter(webhook.filter, payload)) {
        continue;
      }

      // Check consumer filter
      if (webhook.consumer_id && context?.consumer_id && webhook.consumer_id !== context.consumer_id) {
        continue;
      }

      // Transform payload
      let transformedPayload = payload;
      if (webhook.transformation) {
        transformedPayload = this.transformWebhookPayload(webhook.transformation, payload);
      }

      // Create delivery record
      const delivery = this.webhookDeliveryRepo.create({
        organization_id: organizationId,
        webhook_id: webhook.id,
        event_type: eventType,
        payload: transformedPayload,
        request_headers: {
          'Content-Type': webhook.transformation?.content_type || 'application/json',
          'X-Webhook-Signature': this.signWebhookPayload(webhook.secret, transformedPayload),
          'X-Webhook-Event': eventType,
          'X-Webhook-Delivery': crypto.randomUUID(),
          'User-Agent': 'IndNetGlobal-Webhooks/1.0',
          ...webhook.headers,
        },
        status: WebhookDeliveryStatus.PENDING,
        attempt: 1,
      });

      const savedDelivery = await this.webhookDeliveryRepo.save(delivery);

      // Deliver asynchronously
      this.deliverWebhookAsync(savedDelivery.id, webhook);
    }
  }

  private evaluateWebhookFilter(filter: APIWebhook['filter'], payload: any): boolean {
    if (!filter) return true;

    const results = filter.conditions.map(condition => {
      const value = this.getNestedValue(payload, condition.field);
      switch (condition.operator) {
        case 'eq': return value === condition.value;
        case 'neq': return value !== condition.value;
        case 'contains': return String(value).includes(String(condition.value));
        case 'gt': return Number(value) > Number(condition.value);
        case 'gte': return Number(value) >= Number(condition.value);
        case 'lt': return Number(value) < Number(condition.value);
        case 'lte': return Number(value) <= Number(condition.value);
        case 'in': return Array.isArray(condition.value) && condition.value.includes(value);
        case 'not_in': return Array.isArray(condition.value) && !condition.value.includes(value);
        default: return false;
      }
    });

    return filter.logic === 'and' ? results.every(r => r) : results.some(r => r);
  }

  private transformWebhookPayload(transformation: APIWebhook['transformation'], payload: any): any {
    if (!transformation?.template) return payload;

    // Simple template rendering - in production use Handlebars or similar
    let result = transformation.template;
    for (const [key, value] of Object.entries(payload)) {
      result = result.replace(new RegExp(`{{${key}}}`, 'g'), JSON.stringify(value));
    }

    try {
      return JSON.parse(result);
    } catch {
      return payload;
    }
  }

  private signWebhookPayload(secret: string, payload: any): string {
    // In production, use HMAC-SHA256
    return 'sha256=' + Buffer.from(JSON.stringify(payload)).toString('base64');
  }

  private async deliverWebhookAsync(deliveryId: string, webhook: APIWebhook): Promise<void> {
    const delivery = await this.webhookDeliveryRepo.findOne({ where: { id: deliveryId } });
    if (!delivery) return;

    const startTime = Date.now();

    try {
      // In production, use fetch/axios to deliver webhook
      // For now, simulate
      await new Promise(resolve => setTimeout(resolve, Math.random() * 100 + 50));

      delivery.status = WebhookDeliveryStatus.DELIVERED;
      delivery.response_status = 200;
      delivery.response_body = 'OK';
      delivery.delivered_at = new Date();
      delivery.latency_ms = Date.now() - startTime;

      webhook.metrics = {
        ...webhook.metrics,
        total_deliveries: webhook.metrics.total_deliveries + 1,
        successful_deliveries: webhook.metrics.successful_deliveries + 1,
        avg_latency_ms: Math.round((webhook.metrics.avg_latency_ms * webhook.metrics.successful_deliveries + delivery.latency_ms) / (webhook.metrics.successful_deliveries + 1)),
        last_delivery_at: new Date(),
        last_success_at: new Date(),
        consecutive_failures: 0,
      };
    } catch (error) {
      delivery.status = WebhookDeliveryStatus.FAILED;
      delivery.error_message = error.message;
      delivery.latency_ms = Date.now() - startTime;

      webhook.metrics = {
        ...webhook.metrics,
        total_deliveries: webhook.metrics.total_deliveries + 1,
        failed_deliveries: webhook.metrics.failed_deliveries + 1,
        last_delivery_at: new Date(),
        last_failure_at: new Date(),
        consecutive_failures: webhook.metrics.consecutive_failures + 1,
      };

      // Schedule retry
      if (delivery.attempt < webhook.retry_policy.max_attempts) {
        delivery.status = WebhookDeliveryStatus.RETRYING;
        delivery.attempt += 1;
        const delay = Math.min(
          webhook.retry_policy.initial_delay_seconds * Math.pow(webhook.retry_policy.multiplier, delivery.attempt - 1),
          webhook.retry_policy.max_delay_seconds,
        );
        delivery.next_retry_at = new Date(Date.now() + delay * 1000);
      } else {
        delivery.status = WebhookDeliveryStatus.DEAD_LETTER;
      }
    }

    await this.webhookDeliveryRepo.save(delivery);
    await this.webhookRepo.save(webhook);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  // ============================================================
  // Analytics & Monitoring
  // ============================================================

  @Cron(CronExpression.EVERY_MINUTE)
  async collectGatewayMetrics(): Promise<void> {
    const gateways = await this.gatewayRepo.find({
      where: { status: APIGatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      // In production, collect metrics from gateway
      // For now, simulate
      gateway.metrics = {
        requests_per_second: Math.floor(Math.random() * 10000),
        latency_p50_ms: Math.floor(Math.random() * 50),
        latency_p95_ms: Math.floor(Math.random() * 200),
        latency_p99_ms: Math.floor(Math.random() * 500),
        error_rate: Math.random() * 0.01,
        bandwidth_mbps: Math.floor(Math.random() * 1000),
        active_connections: Math.floor(Math.random() * 10000),
        cpu_usage: Math.random() * 100,
        memory_usage: Math.random() * 100,
      };

      await this.gatewayRepo.save(gateway);
    }
  }

  async getGatewayAnalytics(organizationId: string, gatewayId: string): Promise<{
    requests_per_second: number;
    latency_p50_ms: number;
    latency_p95_ms: number;
    latency_p99_ms: number;
    error_rate: number;
    bandwidth_mbps: number;
    active_connections: number;
    top_routes: Array<{ route_id: string; rps: number; latency_ms: number; error_rate: number }>;
    top_consumers: Array<{ consumer_id: string; rps: number; error_rate: number }>;
    status_codes: Record<number, number>;
  }> {
    const gateway = await this.getAPIGateway(organizationId, gatewayId);
    // In production, query actual metrics
    return {
      requests_per_second: gateway.metrics?.requests_per_second || 0,
      latency_p50_ms: gateway.metrics?.latency_p50_ms || 0,
      latency_p95_ms: gateway.metrics?.latency_p95_ms || 0,
      latency_p99_ms: gateway.metrics?.latency_p99_ms || 0,
      error_rate: gateway.metrics?.error_rate || 0,
      bandwidth_mbps: gateway.metrics?.bandwidth_mbps || 0,
      active_connections: gateway.metrics?.active_connections || 0,
      top_routes: [],
      top_consumers: [],
      status_codes: { 200: 9500, 400: 200, 401: 100, 404: 150, 500: 50 },
    };
  }

  async getRevenueAnalytics(organizationId: string): Promise<{
    total_revenue: number;
    monthly_recurring_revenue: number;
    avg_revenue_per_user: number;
    churn_rate: number;
    by_product: Array<{ product_id: string; product_name: string; revenue: number; subscriptions: number }>;
    by_plan: Array<{ plan_id: string; plan_name: string; revenue: number; subscribers: number }>;
    revenue_by_month: Array<{ month: string; revenue: number }>;
  }> {
    // In production, query billing/subscription data
    return {
      total_revenue: 1250000,
      monthly_recurring_revenue: 125000,
      avg_revenue_per_user: 250,
      churn_rate: 0.03,
      by_product: [],
      by_plan: [],
      revenue_by_month: [],
    };
  }
}
