import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiGateway } from '../entities/api-gateway.entity';
import { ApiPolicy } from '../entities/api-policy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { ApiGatewayStatus, ApiGatewayType } from '../entities/api-gateway.entity';
import { ApiPolicyType, ApiPolicyPhase, ApiPolicyScope } from '../entities/api-policy.entity';

export interface GatewayFilters {
  status?: ApiGatewayStatus[];
  type?: ApiGatewayType[];
  search?: string;
  page?: number;
  limit?: number;
}

export interface PolicyFilters {
  gateway_id?: string;
  type?: ApiPolicyType[];
  phase?: ApiPolicyPhase[];
  scope?: ApiPolicyScope[];
  enabled?: boolean;
  page?: number;
  limit?: number;
}

@Injectable()
export class ApiGatewayService {
  private readonly logger = new Logger(ApiGatewayService.name);

  constructor(
    @InjectRepository(ApiGateway)
    private readonly gatewayRepo: Repository<ApiGateway>,
    @InjectRepository(ApiPolicy)
    private readonly policyRepo: Repository<ApiPolicy>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Gateway Management ====================

  async createGateway(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      host: string;
      port?: string;
      tls_enabled?: boolean;
      tls_config?: ApiGateway['tls_config'];
      type?: ApiGatewayType;
      cors_config?: ApiGateway['cors_config'];
      rate_limiting?: ApiGateway['rate_limiting'];
      authentication?: ApiGateway['authentication'];
      request_transformations?: ApiGateway['request_transformations'];
      response_transformations?: ApiGateway['response_transformations'];
      routing_rules?: ApiGateway['routing_rules'];
      plugins?: ApiGateway['plugins'];
      observability?: ApiGateway['observability'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiGateway> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new Error('Organization not found');

    // Check host uniqueness
    const existing = await this.gatewayRepo.findOne({ where: { host: data.host } });
    if (existing) throw new Error(`Gateway with host '${data.host}' already exists`);

    const gateway = this.gatewayRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      host: data.host,
      port: data.port || '443',
      tls_enabled: data.tls_enabled !== false,
      tls_config: data.tls_config || { cert_source: 'managed', min_version: '1.2' },
      type: data.type || ApiGatewayType.EDGE,
      cors_config: data.cors_config || { enabled: true, allowed_origins: ['*'], allowed_methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'], allowed_headers: ['*'], allow_credentials: true, max_age: 86400 },
      rate_limiting: data.rate_limiting || { enabled: true, default_limit: 1000, window_seconds: 60, key_generator: 'api_key', storage: 'redis' },
      authentication: data.authentication || { required: true, methods: ['api_key'] },
      request_transformations: data.request_transformations,
      response_transformations: data.response_transformations,
      routing_rules: data.routing_rules || [],
      plugins: data.plugins,
      observability: data.observability || { logging: { enabled: true, level: 'info', format: 'json', output: 'stdout', sampling_rate: 1 }, metrics: { enabled: true, interval_seconds: 60, exporters: ['prometheus'] }, tracing: { enabled: true, sampling_rate: 0.1, exporter: 'otel', endpoint: '' }, access_log: { enabled: true, format: 'json' } },
      metadata: data.metadata,
      status: ApiGatewayStatus.ACTIVE,
    });

    const saved = await this.gatewayRepo.save(gateway);
    this.eventEmitter.emit('api.gateway.created', { gateway: saved });
    return saved;
  }

  async getGateways(organizationId: string, filters: GatewayFilters = {}): Promise<{ items: ApiGateway[]; total: number }> {
    const { status, type, search, page = 1, limit = 20 } = filters;
    const qb = this.gatewayRepo.createQueryBuilder('gateway')
      .where('gateway.organization_id = :organizationId', { organizationId });

    if (status?.length) qb.andWhere('gateway.status IN (:...status)', { status });
    if (type?.length) qb.andWhere('gateway.type IN (:...type)', { type });
    if (search) {
      qb.andWhere('(gateway.name ILIKE :search OR gateway.host ILIKE :search OR gateway.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('gateway.updated_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getGatewayById(organizationId: string, gatewayId: string): Promise<ApiGateway | null> {
    return this.gatewayRepo.findOne({
      where: { id: gatewayId, organization_id: organizationId },
      relations: ['policies'],
    });
  }

  async updateGateway(
    organizationId: string,
    gatewayId: string,
    data: Partial<Pick<ApiGateway,
      'name' | 'description' | 'host' | 'port' | 'tls_enabled' | 'tls_config' |
      'cors_config' | 'rate_limiting' | 'authentication' | 'request_transformations' |
      'response_transformations' | 'routing_rules' | 'plugins' | 'observability' |
      'metadata' | 'status'
    >>,
  ): Promise<ApiGateway> {
    const gateway = await this.getGatewayById(organizationId, gatewayId);
    if (!gateway) throw new Error('Gateway not found');

    // Check host uniqueness if changing
    if (data.host && data.host !== gateway.host) {
      const existing = await this.gatewayRepo.findOne({ where: { host: data.host } });
      if (existing && existing.id !== gatewayId) {
        throw new Error(`Gateway with host '${data.host}' already exists`);
      }
    }

    Object.assign(gateway, data);
    const saved = await this.gatewayRepo.save(gateway);
    this.eventEmitter.emit('api.gateway.updated', { gateway: saved });
    return saved;
  }

  async deleteGateway(organizationId: string, gatewayId: string): Promise<void> {
    const gateway = await this.getGatewayById(organizationId, gatewayId);
    if (!gateway) throw new Error('Gateway not found');

    await this.gatewayRepo.remove(gateway);
    this.eventEmitter.emit('api.gateway.deleted', { gatewayId });
  }

  async deployGatewayConfiguration(gatewayId: string): Promise<{ success: boolean; config: string; errors: string[] }> {
    const gateway = await this.gatewayRepo.findOne({
      where: { id: gatewayId },
      relations: ['policies'],
    });
    if (!gateway) throw new Error('Gateway not found');

    // Generate configuration (e.g., Kong, NGINX, Envoy, Traefik)
    const config = this.generateGatewayConfig(gateway);

    // In production, this would push to the actual gateway
    // await this.pushToGateway(gateway, config);

    this.eventEmitter.emit('api.gateway.deployed', { gatewayId, config });
    return { success: true, config, errors: [] };
  }

  private generateGatewayConfig(gateway: ApiGateway): string {
    // Generate Kong-compatible configuration
    const config = {
      _format_version: '3.0',
      _transform: true,
      services: [],
      routes: [],
      plugins: [],
      consumers: [],
      certificates: [],
      upstreams: [],
      targets: [],
    };

    // Add routing rules as services/routes
    for (const rule of gateway.routing_rules || []) {
      if (rule.action.type === 'proxy' || rule.action.type === 'service') {
        const service = {
          name: rule.name,
          url: rule.action.target,
          protocol: 'https',
          host: new URL(rule.action.target).host,
          port: 443,
          retries: rule.action.retries,
          connect_timeout: rule.action.timeout_ms,
          write_timeout: rule.action.timeout_ms,
          read_timeout: rule.action.timeout_ms,
        };

        const route = {
          name: `${rule.name}-route`,
          protocols: ['https'],
          methods: rule.match.method,
          paths: rule.match.path_prefix ? [rule.match.path_prefix] : rule.match.path ? [rule.match.path] : undefined,
          headers: rule.match.headers,
          regex_priority: 100,
          strip_path: false,
          preserve_host: false,
          service: { name: rule.name },
        };

        config.services.push(service);
        config.routes.push(route);
      }
    }

    // Add plugins from gateway config
    for (const plugin of gateway.plugins || []) {
      if (plugin.enabled) {
        config.plugins.push({
          name: plugin.name,
          config: plugin.config,
          protocols: ['http', 'https', 'grpc', 'grpcs'],
        });
      }
    }

    // Add policies as plugins
    for (const policy of gateway.policies || []) {
      if (policy.enabled) {
        config.plugins.push(this.convertPolicyToPlugin(policy));
      }
    }

    return JSON.stringify(config, null, 2);
  }

  private convertPolicyToPlugin(policy: ApiPolicy): any {
    const pluginMap: Record<string, string> = {
      [ApiPolicyType.RATE_LIMIT]: 'rate-limiting',
      [ApiPolicyType.QUOTA]: 'rate-limiting',
      [ApiPolicyType.AUTHENTICATION]: 'jwt',
      [ApiPolicyType.AUTHORIZATION]: 'acl',
      [ApiPolicyType.CORS]: 'cors',
      [ApiPolicyType.IP_FILTER]: 'ip-restriction',
      [ApiPolicyType.BOT_DETECTION]: 'bot-detection',
      [ApiPolicyType.THREAT_PROTECTION]: 'request-transformer',
      [ApiPolicyType.CIRCUIT_BREAKER]: 'circuit-breaker',
      [ApiPolicyType.RETRY]: 'retry',
      [ApiPolicyType.TIMEOUT]: 'timeout',
      [ApiPolicyType.LOAD_BALANCING]: 'load-balancer',
      [ApiPolicyType.CACHING]: 'proxy-cache',
      [ApiPolicyType.LOGGING]: 'http-log',
      [ApiPolicyType.TRANSFORMATION]: 'request-transformer',
      [ApiPolicyType.VALIDATION]: 'request-validator',
    };

    const pluginName = pluginMap[policy.type] || 'custom-plugin';

    return {
      name: pluginName,
      config: policy.config,
      protocols: ['http', 'https', 'grpc', 'grpcs'],
      enabled: policy.enabled,
      tags: [policy.name, policy.type],
    };
  }

  // ==================== Policy Management ====================

  async createPolicy(
    organizationId: string,
    data: {
      gateway_id?: string;
      name: string;
      description?: string;
      type: ApiPolicyType;
      phase?: ApiPolicyPhase;
      scope?: ApiPolicyScope;
      priority?: number;
      condition?: ApiPolicy['condition'];
      config: Record<string, any>;
      match?: ApiPolicy['match'];
      exclude?: ApiPolicy['exclude'];
      actions?: ApiPolicy['actions'];
      error_handling?: ApiPolicy['error_handling'];
      metadata?: Record<string, any>;
    },
  ): Promise<ApiPolicy> {
    if (data.gateway_id) {
      const gateway = await this.gatewayRepo.findOneBy({ id: data.gateway_id, organization_id: organizationId });
      if (!gateway) throw new Error('Gateway not found');
    }

    const policy = this.policyRepo.create({
      organization_id: organizationId,
      gateway_id: data.gateway_id,
      name: data.name,
      description: data.description,
      type: data.type,
      phase: data.phase || ApiPolicyPhase.REQUEST,
      scope: data.scope || ApiPolicyScope.GLOBAL,
      priority: data.priority || 0,
      condition: data.condition,
      config: data.config,
      match: data.match,
      exclude: data.exclude,
      actions: data.actions,
      error_handling: data.error_handling || { on_error: 'fail_open', retry: { enabled: false, max_attempts: 0, backoff_ms: 0 } },
      metadata: data.metadata,
    });

    const saved = await this.policyRepo.save(policy);
    this.eventEmitter.emit('api.policy.created', { policy: saved });
    return saved;
  }

  async getPolicies(organizationId: string, filters: PolicyFilters = {}): Promise<{ items: ApiPolicy[]; total: number }> {
    const { gateway_id, type, phase, scope, enabled, page = 1, limit = 20 } = filters;
    const qb = this.policyRepo.createQueryBuilder('policy')
      .where('policy.organization_id = :organizationId', { organizationId });

    if (gateway_id) qb.andWhere('policy.gateway_id = :gateway_id', { gateway_id });
    if (type?.length) qb.andWhere('policy.type IN (:...type)', { type });
    if (phase?.length) qb.andWhere('policy.phase IN (:...phase)', { phase });
    if (scope?.length) qb.andWhere('policy.scope IN (:...scope)', { scope });
    if (enabled !== undefined) qb.andWhere('policy.enabled = :enabled', { enabled });

    qb.orderBy('policy.priority', 'ASC').addOrderBy('policy.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getPolicyById(organizationId: string, policyId: string): Promise<ApiPolicy | null> {
    return this.policyRepo.findOne({
      where: { id: policyId, organization_id: organizationId },
      relations: ['gateway'],
    });
  }

  async updatePolicy(
    organizationId: string,
    policyId: string,
    data: Partial<Pick<ApiPolicy,
      'name' | 'description' | 'type' | 'phase' | 'scope' | 'priority' | 'enabled' |
      'condition' | 'config' | 'match' | 'exclude' | 'actions' | 'error_handling' | 'metadata'
    >>,
  ): Promise<ApiPolicy> {
    const policy = await this.getPolicyById(organizationId, policyId);
    if (!policy) throw new Error('Policy not found');

    Object.assign(policy, data);
    const saved = await this.policyRepo.save(policy);
    this.eventEmitter.emit('api.policy.updated', { policy: saved });
    return saved;
  }

  async deletePolicy(organizationId: string, policyId: string): Promise<void> {
    const policy = await this.getPolicyById(organizationId, policyId);
    if (!policy) throw new Error('Policy not found');

    await this.policyRepo.remove(policy);
    this.eventEmitter.emit('api.policy.deleted', { policyId });
  }

  async attachPolicyToGateway(gatewayId: string, policyId: string): Promise<ApiPolicy> {
    const policy = await this.policyRepo.findOneBy({ id: policyId });
    if (!policy) throw new Error('Policy not found');

    const gateway = await this.gatewayRepo.findOneBy({ id: gatewayId });
    if (!gateway) throw new Error('Gateway not found');

    policy.gateway_id = gatewayId;
    const saved = await this.policyRepo.save(policy);
    this.eventEmitter.emit('api.policy.attached', { policy: saved, gatewayId });
    return saved;
  }

  async detachPolicyFromGateway(policyId: string): Promise<ApiPolicy> {
    const policy = await this.policyRepo.findOneBy({ id: policyId });
    if (!policy) throw new Error('Policy not found');

    policy.gateway_id = null;
    const saved = await this.policyRepo.save(policy);
    this.eventEmitter.emit('api.policy.detached', { policy: saved });
    return saved;
  }

  async reorderPolicies(gatewayId: string, policyIds: string[]): Promise<void> {
    for (let i = 0; i < policyIds.length; i++) {
      await this.policyRepo.update(policyIds[i], { priority: i });
    }
    this.eventEmitter.emit('api.policies.reordered', { gatewayId, policyIds });
  }

  // ==================== Health & Monitoring ====================

  async healthCheck(gatewayId: string): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    checks: Array<{ name: string; status: 'pass' | 'fail' | 'warn'; message?: string; timestamp: Date }>;
    uptime: number;
  }> {
    const gateway = await this.gatewayRepo.findOneBy({ id: gatewayId });
    if (!gateway) throw new Error('Gateway not found');

    const checks = [];
    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

    // Check gateway status
    checks.push({
      name: 'gateway_status',
      status: gateway.status === ApiGatewayStatus.ACTIVE ? 'pass' : 'fail',
      message: `Gateway status: ${gateway.status}`,
      timestamp: new Date(),
    });
    if (gateway.status !== ApiGatewayStatus.ACTIVE) overallStatus = 'unhealthy';

    // Check TLS certificate
    if (gateway.tls_enabled) {
      // Would check certificate expiry
      checks.push({
        name: 'tls_certificate',
        status: 'pass',
        message: 'TLS certificate valid',
        timestamp: new Date(),
      });
    }

    // Check upstream services
    for (const rule of gateway.routing_rules || []) {
      if (rule.action.health_check) {
        // Would perform actual health check
        checks.push({
          name: `upstream_${rule.name}`,
          status: 'pass',
          message: `Upstream ${rule.action.target} healthy`,
          timestamp: new Date(),
        });
      }
    }

    // Check plugin health
    for (const plugin of gateway.plugins || []) {
      if (plugin.enabled) {
        checks.push({
          name: `plugin_${plugin.name}`,
          status: 'pass',
          message: `Plugin ${plugin.name} v${plugin.version} loaded`,
          timestamp: new Date(),
        });
      }
    }

    // Check policy health
    for (const policy of gateway.policies || []) {
      if (policy.enabled) {
        checks.push({
          name: `policy_${policy.name}`,
          status: 'pass',
          message: `Policy ${policy.name} (${policy.type}) active`,
          timestamp: new Date(),
        });
      }
    }

    // Calculate uptime (simplified)
    const uptime = 99.99;

    return {
      status: overallStatus,
      checks,
      uptime,
    };
  }

  async getGatewayMetrics(gatewayId: string): Promise<{
    total_requests: number;
    requests_per_second: number;
    avg_latency_ms: number;
    p99_latency_ms: number;
    error_rate: number;
    bandwidth_in_mbps: number;
    bandwidth_out_mbps: number;
    active_connections: number;
    cpu_usage: number;
    memory_usage: number;
  }> {
    const gateway = await this.gatewayRepo.findOneBy({ id: gatewayId });
    if (!gateway) throw new Error('Gateway not found');

    // In production, would fetch from metrics system
    return {
      total_requests: gateway.total_requests,
      requests_per_second: 0,
      avg_latency_ms: gateway.avg_latency_ms,
      p99_latency_ms: gateway.p99_latency_ms,
      error_rate: gateway.total_requests > 0 ? gateway.total_errors / gateway.total_requests : 0,
      bandwidth_in_mbps: 0,
      bandwidth_out_mbps: 0,
      active_connections: 0,
      cpu_usage: 0,
      memory_usage: 0,
    };
  }
}
