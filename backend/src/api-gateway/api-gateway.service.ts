import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  ApiRoute,
  ApiGatewayKey,
  ApiGatewayLog,
  ApiVersion,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { HttpMethod, RouteStatus } from './dto/api-gateway.dto';

@Injectable()
export class ApiGatewayService {
  private readonly logger = new Logger(ApiGatewayService.name);

  constructor(
    @InjectRepository(ApiRoute)
    private readonly routeRepo: Repository<ApiRoute>,
    @InjectRepository(ApiGatewayKey)
    private readonly keyRepo: Repository<ApiGatewayKey>,
    @InjectRepository(ApiGatewayLog)
    private readonly logRepo: Repository<ApiGatewayLog>,
    @InjectRepository(ApiVersion)
    private readonly versionRepo: Repository<ApiVersion>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Route Management
  // ============================================================

  async createRoute(
    orgId: string,
    userId: string,
    dto: {
      route_path: string;
      method: string;
      target_service: string;
      target_path: string;
      target_url?: string;
      headers?: Record<string, any>;
      query_params?: Record<string, any>;
      request_transform?: Record<string, any>;
      response_transform?: Record<string, any>;
      rate_limit?: Record<string, any>;
      auth_config?: Record<string, any>;
      circuit_breaker?: Record<string, any>;
      metadata?: Record<string, any>;
      allow_caching?: boolean;
      cache_ttl_seconds?: number;
      versioning?: string[];
    },
  ) {
    const validMethods = Object.values(HttpMethod);
    if (!validMethods.includes(dto.method as HttpMethod)) {
      throw new BadRequestException(`Invalid method. Valid: ${validMethods.join(', ')}`);
    }

    const normalizedPath = dto.route_path.startsWith('/') ? dto.route_path : `/${dto.route_path}`;

    // Check for duplicate route
    const existing = await this.routeRepo.findOne({
      where: {
        organization_id: orgId,
        route_path: normalizedPath,
        method: dto.method,
      },
    });
    if (existing) {
      throw new ConflictException(`Route ${dto.method} ${normalizedPath} already exists`);
    }

    const route = this.routeRepo.create({
      organization_id: orgId,
      route_path: normalizedPath,
      method: dto.method,
      target_service: dto.target_service,
      target_path: dto.target_path,
      target_url: dto.target_url,
      headers: dto.headers || { authorization: 'pass_through', 'x-api-key': 'pass_through' },
      query_params: dto.query_params || {},
      request_transform: dto.request_transform || {},
      response_transform: dto.response_transform || {},
      rate_limit: dto.rate_limit || {
        requests_per_minute: 100,
        burst: 10,
      },
      auth_config: dto.auth_config || {
        api_key_required: true,
        jwt_required: false,
        required_scopes: [],
        allowed_roles: [],
      },
      circuit_breaker: dto.circuit_breaker || {
        threshold: 5,
        timeout: 30000,
        reset_time: 60,
      },
      metadata: dto.metadata || {},
      allow_caching: dto.allow_caching ?? true,
      cache_ttl_seconds: dto.cache_ttl_seconds ?? 300,
      versioning: dto.versioning || null,
      created_by: userId,
    });

    const saved = await this.routeRepo.save(route);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_route.created',
      resource_type: 'api_route',
      resource_id: saved.id,
      metadata: { method: saved.method, path: saved.route_path },
    });

    return saved;
  }

  async getRoutes(orgId: string, filters?: { status?: string; method?: string }) {
    const query = this.routeRepo.createQueryBuilder('route').where('route.organization_id = :orgId', { orgId });

    if (filters?.status && filters.status !== 'all') {
      query.andWhere('route.status = :status', { status: filters.status });
    }
    if (filters?.method) {
      query.andWhere('route.method = :method', { method: filters.method.toUpperCase() });
    }

    return query.orderBy('route.route_path', 'ASC').addOrderBy('route.method', 'ASC').getMany();
  }

  async getRoute(orgId: string, routeId: string) {
    const route = await this.routeRepo.findOne({
      where: { id: routeId, organization_id: orgId },
    });
    if (!route) throw new NotFoundException('Route not found');
    return route;
  }

  async updateRoute(
    orgId: string,
    userId: string,
    routeId: string,
    updates: Partial<ApiRoute>,
  ) {
    const route = await this.getRoute(orgId, routeId);

    Object.assign(route, updates);
    const saved = await this.routeRepo.save(route);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_route.updated',
      resource_type: 'api_route',
      resource_id: routeId,
      metadata: { updated_fields: Object.keys(updates) },
    });

    return saved;
  }

  async deleteRoute(orgId: string, userId: string, routeId: string) {
    const route = await this.getRoute(orgId, routeId);
    await this.routeRepo.softDelete(routeId);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_route.deleted',
      resource_type: 'api_route',
      resource_id: routeId,
    });
  }

  async duplicateRoute(
    orgId: string,
    userId: string,
    routeId: string,
    newName?: string,
  ) {
    const original = await this.getRoute(orgId, routeId);

    const duplicate = this.routeRepo.create({
      ...original,
      id: undefined,
      route_path: newName || original.route_path,
      is_active: false,
      hit_count: 0,
      error_count: 0,
      avg_response_time_ms: null,
      created_by: userId,
    });

    const saved = await this.routeRepo.save(duplicate);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_route.duplicate',
      resource_type: 'api_route',
      resource_id: saved.id,
      metadata: { original_route_id: routeId },
    });

    return saved;
  }

  // ============================================================
  // API Key Management
  // ============================================================

  async createApiKey(
    orgId: string,
    userId: string,
    dto: {
      key_name: string;
      scopes?: Record<string, any>;
      allowed_routes?: string[];
      rate_limit?: Record<string, any>;
      callback_url?: string;
      expires_in_hours?: number;
      metadata?: Record<string, any>;
    },
  ) {
    const existing = await this.keyRepo.findOne({
      where: { organization_id: orgId, key_name: dto.key_name },
    });
    if (existing) throw new ConflictException('API key name already exists');

    const rawKey = `indnet_${orgId.slice(0, 8)}_${Math.random().toString(36).slice(2, 15)}${Math.random().toString(36).slice(2, 8)}`;
    const keyPrefix = rawKey.slice(-12);

    const crypto = await import('crypto');
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const key = this.keyRepo.create({
      organization_id: orgId,
      key_name: dto.key_name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: dto.scopes || { 'read': true, 'write': false },
      allowed_routes: dto.allowed_routes || [],
      rate_limit: dto.rate_limit || {
        requests_per_minute: 1000,
        burst: 100,
      },
      callback_url: dto.callback_url,
      expires_at: dto.expires_in_hours
        ? new Date(Date.now() + dto.expires_in_hours * 60 * 60 * 1000)
        : null,
      metadata: dto.metadata || {},
      created_by: userId,
    });

    const saved = await this.keyRepo.save(key);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_key.created',
      resource_type: 'api_key',
      resource_id: saved.id,
      metadata: { key_name: saved.key_name },
    });

    return { ...saved, raw_key: rawKey };
  }

  async getApiKeys(orgId: string, includeHashes = false) {
    const keys = await this.keyRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    if (includeHashes) return keys;
    return keys.map(({ key_hash, ...rest }) => rest);
  }

  async getApiKey(orgId: string, keyId: string) {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');
    return { ...key, key_hash: undefined };
  }

  async validateApiKey(keyHash: string): Promise<ApiGatewayKey | null> {
    const key = await this.keyRepo.findOne({
      where: { key_hash: keyHash, is_active: true },
    });
    if (!key) return null;
    if (key.expires_at && new Date(key.expires_at) < new Date()) return null;

    key.last_used_at = new Date();
    key.usage_count = (key.usage_count || 0) + 1;
    await this.keyRepo.save(key);

    return key;
  }

  async rotateApiKey(orgId: string, userId: string, keyId: string) {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');

    const oldHash = key.key_hash;
    const oldPrefix = key.key_prefix;

    const rawKey = `indnet_${orgId.slice(0, 8)}_${Math.random().toString(36).slice(2, 15)}${Math.random().toString(36).slice(2, 8)}`;
    const newPrefix = rawKey.slice(-12);
    const crypto = await import('crypto');
    const newHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    key.key_hash = newHash;
    key.key_prefix = newPrefix;
    key.last_used_at = null;
    key.usage_count = 0;

    await this.keyRepo.save(key);

    // Log the rotation
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_key.rotated',
      resource_type: 'api_key',
      resource_id: keyId,
      metadata: { old_prefix: oldPrefix },
    });

    return { ...key, raw_key: rawKey };
  }

  async revokeApiKey(orgId: string, userId: string, keyId: string) {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');

    key.is_active = false;

    await this.keyRepo.save(key);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_key.revoked',
      resource_type: 'api_key',
      resource_id: keyId,
      metadata: { key_name: key.key_name },
    });

    return { revoked: true };
  }

  async getKeyStats(orgId: string, keyId: string) {
    const key = await this.keyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');

    const logs = await this.logRepo.find({
      where: { organization_id: orgId, key_id: keyId },
      order: { created_at: 'DESC' },
      take: 100,
    });

    const totalRequests = logs.length;
    const errors = logs.filter(l => l.status_code && l.status_code >= 400).length;
    const avgResponseTime = totalRequests > 0
      ? logs.reduce((sum, l) => sum + (l.response_time_ms || 0), 0) / totalRequests
      : 0;

    return {
      key_name: key.key_name,
      key_prefix: key.key_prefix,
      is_active: key.is_active,
      usage_count: key.usage_count,
      last_used_at: key.last_used_at,
      expires_at: key.expires_at,
      total_requests: totalRequests,
      error_count: errors,
      error_rate: totalRequests > 0 ? (errors / totalRequests) * 100 : 0,
      avg_response_time_ms: Math.round(avgResponseTime),
      recent_logs: logs.slice(0, 10),
    };
  }

  // ============================================================
  // Request Logging
  // ============================================================

  async logRequest(orgId: string, dto: {
    route_id?: string;
    route_path: string;
    method: string;
    key_id?: string;
    status_code?: number;
    response_time_ms?: number;
    request_size_bytes?: number;
    response_size_bytes?: number;
    client_ip?: string;
    user_agent?: string;
    error_message?: string;
    metadata?: Record<string, any>;
  }) {
    const log = this.logRepo.create({
      organization_id: orgId,
      ...dto,
      requested_at: new Date(),
      completed_at: new Date(),
    });
    return this.logRepo.save(log);
  }

  async getRequestLogs(
    orgId: string,
    filters: {
      route_id?: string;
      route_path?: string;
      method?: string;
      min_status?: number;
      max_status?: number;
      date_from?: Date;
      date_to?: Date;
      limit?: number;
    } = {},
  ) {
    const query = this.logRepo.createQueryBuilder('log').where('log.organization_id = :orgId', { orgId });

    if (filters.route_id) query.andWhere('log.route_id = :routeId', { routeId: filters.route_id });
    if (filters.route_path) query.andWhere('log.route_path ILIKE :path', { path: `%${filters.route_path}%` });
    if (filters.method) query.andWhere('log.method = :method', { method: filters.method.toUpperCase() });
    if (filters.min_status !== undefined) query.andWhere('log.status_code >= :minStatus', { minStatus: filters.min_status });
    if (filters.max_status !== undefined) query.andWhere('log.status_code <= :maxStatus', { maxStatus: filters.max_status });
    if (filters.date_from) query.andWhere('log.created_at >= :dateFrom', { dateFrom: filters.date_from });
    if (filters.date_to) query.andWhere('log.created_at <= :dateTo', { dateTo: filters.date_to });

    return query
      .orderBy('log.created_at', 'DESC')
      .take(filters.limit || 100)
      .getMany();
  }

  async getGatewayAnalytics(orgId: string, period: 'hour' | 'day' | 'week' | 'month' = 'day') {
    const now = new Date();
    const periodStart = new Date();

    switch (period) {
      case 'hour':
        periodStart.setHours(now.getHours() - 1);
        break;
      case 'day':
        periodStart.setDate(now.getDate() - 1);
        break;
      case 'week':
        periodStart.setDate(now.getDate() - 7);
        break;
      case 'month':
        periodStart.setMonth(now.getMonth() - 1);
        break;
    }

    const [routes, keys, logs] = await Promise.all([
      this.routeRepo.find({ where: { organization_id: orgId } }),
      this.keyRepo.find({ where: { organization_id: orgId, is_active: true } }),
      this.logRepo.find({
        where: {
          organization_id: orgId,
          created_at: Between(periodStart, now),
        },
      }),
    ]);

    const totalRequests = logs.length;
    const avgResponseTime = totalRequests > 0
      ? logs.reduce((a, b) => a + (b.response_time_ms || 0), 0) / totalRequests
      : 0;
    const errorLogs = logs.filter((l) => l.status_code && l.status_code >= 400);
    const errorCount = errorLogs.length;

    const requestsByMethod: Record<string, number> = {};
    const requestsByStatus: Record<string, number> = {};
    const topRoutes: Record<string, { count: number; avg_response_time: number }> = {};

    for (const log of logs) {
      const method = log.method || 'UNKNOWN';
      requestsByMethod[method] = (requestsByMethod[method] || 0) + 1;

      const status = log.status_code?.toString() || '0';
      requestsByStatus[status] = (requestsByStatus[status] || 0) + 1;

      const routeKey = `${log.method} ${log.route_path}`;
      if (!topRoutes[routeKey]) {
        topRoutes[routeKey] = { count: 0, avg_response_time: 0, total_time: 0 };
      }
      topRoutes[routeKey].count += 1;
      topRoutes[routeKey].total_time += log.response_time_ms || 0;
    }

    // Calculate averages
    for (const key of Object.keys(topRoutes)) {
      topRoutes[key].avg_response_time = Math.round(
        topRoutes[key].total_time / topRoutes[key].count,
      );
      delete topRoutes[key].total_time;
    }

    return {
      period,
      period_start: periodStart,
      period_end: now,
      total_routes: routes.length,
      active_routes: routes.filter((r) => r.is_active !== false).length,
      total_api_keys: keys.length,
      active_api_keys: keys.filter((k) => k.is_active).length,
      total_requests: totalRequests,
      avg_response_time_ms: Math.round(avgResponseTime),
      error_count: errorCount,
      error_rate: totalRequests > 0 ? (errorCount / totalRequests) * 100 : 0,
      requests_by_method: requestsByMethod,
      requests_by_status: requestsByStatus,
      top_routes: Object.entries(topRoutes)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 10)
        .map(([route, stats]) => ({ route, ...stats })),
    };
  }

  // ============================================================
  // API Versioning
  // ============================================================

  async createApiVersion(
    orgId: string,
    userId: string,
    dto: {
      version: string;
      path_prefix: string;
      deprecated: boolean;
      deprecated_message?: string;
      sunset_date?: Date;
      migration_guide?: string;
    },
  ) {
    const existing = await this.versionRepo.findOne({
      where: { organization_id: orgId, version: dto.version },
    });
    if (existing) throw new ConflictException(`Version ${dto.version} already exists`);

    const version = this.versionRepo.create({
      organization_id: orgId,
      version: dto.version,
      path_prefix: dto.path_prefix,
      is_active: true,
      deprecated: dto.deprecated || false,
      deprecated_message: dto.deprecated_message,
      sunset_date: dto.sunset_date,
      migration_guide: dto.migration_guide,
      deployed_at: new Date(),
      created_by: userId,
    });

    const saved = await this.versionRepo.save(version);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_version.created',
      resource_type: 'api_version',
      resource_id: saved.id,
      metadata: { version: saved.version },
    });

    return saved;
  }

  async listApiVersions(orgId: string) {
    return this.versionRepo.find({
      where: { organization_id: orgId },
      order: { deployed_at: 'DESC' },
    });
  }

  async getActiveVersions(orgId: string) {
    return this.versionRepo.find({
      where: { organization_id: orgId, is_active: true, deprecated: false },
      order: { deployed_at: 'DESC' },
    });
  }

  async deprecateVersion(orgId: string, userId: string, versionId: string, message?: string) {
    const version = await this.versionRepo.findOne({
      where: { id: versionId, organization_id: orgId },
    });
    if (!version) throw new NotFoundException('Version not found');

    version.deprecated = true;
    version.deprecated_message = message || 'This API version has been deprecated';
    version.deprecated_at = new Date();

    await this.versionRepo.save(version);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_version.deprecated',
      resource_type: 'api_version',
      resource_id: versionId,
      metadata: { version: version.version },
    });

    return version;
  }

  async setVersionSunset(orgId: string, userId: string, versionId: string, sunsetDate: Date) {
    const version = await this.versionRepo.findOne({
      where: { id: versionId, organization_id: orgId },
    });
    if (!version) throw new NotFoundException('Version not found');

    version.sunset_date = sunsetDate;

    await this.versionRepo.save(version);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action: 'api_version.sunset_set',
      resource_type: 'api_version',
      resource_id: versionId,
      metadata: { sunset_date: sunsetDate.toISOString() },
    });

    return version;
  }

  // ============================================================
  // Route Validation Helper
  // ============================================================

  async validateRouteAccess(orgId: string, method: string, path: string, apiKeyHash?: string) {
    // First check if there's a matching route
    const route = await this.routeRepo.findOne({
      where: {
        organization_id: orgId,
        route_path: path,
        method: method,
        is_active: true,
      },
    });

    if (!route) return { allowed: false, reason: 'Route not found' };

    // If API key validation is required
    if (route.auth_config?.api_key_required && !apiKeyHash) {
      return { allowed: false, reason: 'API key required' };
    }

    if (apiKeyHash) {
      const key = await this.validateApiKey(apiKeyHash);
      if (!key) return { allowed: false, reason: 'Invalid or expired API key' };

      // Check if key is allowed for this route
      if (key.allowed_routes && key.allowed_routes.length > 0) {
        const routeKey = `${method} ${path}`;
        if (!key.allowed_routes.includes(routeKey) && !key.allowed_routes.includes('*')) {
          return { allowed: false, reason: 'API key not authorized for this route' };
        }
      }

      // Check scopes
      if (route.auth_config?.required_scopes?.length > 0) {
        const keyScopes = JSON.stringify(key.scopes || {});
        const hasScope = route.auth_config.required_scopes.some((scope: string) =>
          keyScopes.includes(scope) || keyScopes.includes('*'),
        );
        if (!hasScope) return { allowed: false, reason: 'Insufficient scopes' };
      }
    }

    return { allowed: true, route, key: apiKeyHash ? true : false };
  }
}

// Helper for TypeORM Between function
function Between(from: Date, to: Date) {
  return { from, to };
}