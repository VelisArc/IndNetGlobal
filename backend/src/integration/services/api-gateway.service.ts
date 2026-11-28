import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiEndpointEntity, HttpMethod, EndpointType } from '../entities/api-endpoint.entity';
import { TransformationEntity } from '../entities/transformation.entity';
import { CredentialEntity } from '../entities/credential.entity';
import { CredentialService } from './credential.service';
import { TransformationService } from './transformation.service';
import { ConnectorService } from './connector.service';

export interface ApiCallOptions {
  method: HttpMethod;
  path: string;
  query?: Record<string, any>;
  body?: any;
  headers?: Record<string, string>;
  pathParams?: Record<string, string>;
  organizationId: string;
}

export interface ApiCallResult {
  status: number;
  data: any;
  headers: Record<string, string>;
  duration_ms: number;
  from_cache: boolean;
}

@Injectable()
export class ApiGatewayService {
  private readonly logger = new Logger(ApiGatewayService.name);
  private routeCache = new Map<string, ApiEndpointEntity>();

  constructor(
    @InjectRepository(ApiEndpointEntity)
    private readonly endpointRepo: Repository<ApiEndpointEntity>,
    @InjectRepository(TransformationEntity)
    private readonly transformationRepo: Repository<TransformationEntity>,
    private readonly credentialService: CredentialService,
    private readonly transformationService: TransformationService,
    private readonly connectorService: ConnectorService,
  ) {}

  async callApi(options: ApiCallOptions): Promise<ApiCallResult> {
    const startTime = Date.now();

    // Find matching endpoint
    const endpoint = await this.findEndpoint(options.method, options.path, options.organizationId);
    if (!endpoint) {
      throw new Error(`No API endpoint found for ${options.method} ${options.path}`);
    }

    if (!endpoint.is_active) {
      throw new Error('API endpoint is not active');
    }

    // Check rate limiting
    await this.checkRateLimit(endpoint, options.organizationId);

    // Validate request
    await this.validateRequest(endpoint, options);

    // Apply request transformation
    let transformedBody = options.body;
    let transformedQuery = options.query;
    let transformedHeaders = options.headers;

    if (endpoint.transformation?.request) {
      const transformation = await this.transformationRepo.findOne({
        where: { id: endpoint.transformation.request },
      });
      if (transformation) {
        const result = await this.transformationService.transform(transformation, {
          body: options.body,
          query: options.query,
          headers: options.headers,
        });
        transformedBody = result.body;
        transformedQuery = result.query;
        transformedHeaders = result.headers;
      }
    }

    // Check cache
    const cacheKey = this.getCacheKey(endpoint, options);
    if (endpoint.caching?.enabled && options.method === 'GET') {
      const cached = await this.getFromCache(cacheKey);
      if (cached) {
        return { ...cached, from_cache: true, duration_ms: Date.now() - startTime };
      }
    }

    // Execute based on endpoint type
    let result: ApiCallResult;

    switch (endpoint.endpoint_type) {
      case EndpointType.EXTERNAL:
        result = await this.callExternalApi(endpoint, {
          method: options.method,
          path: this.interpolatePath(endpoint.path, options.pathParams),
          query: transformedQuery,
          body: transformedBody,
          headers: transformedHeaders,
        });
        break;

      case EndpointType.INTERNAL:
        result = await this.callInternalApi(endpoint, {
          method: options.method,
          path: this.interpolatePath(endpoint.path, options.pathParams),
          query: transformedQuery,
          body: transformedBody,
          headers: transformedHeaders,
        });
        break;

      case EndpointType.WEBHOOK:
        // Webhook endpoints are for receiving, not calling
        throw new Error('Cannot call webhook endpoint type');

      default:
        throw new Error(`Unknown endpoint type: ${endpoint.endpoint_type}`);
    }

    // Apply response transformation
    if (endpoint.transformation?.response && result.status >= 200 && result.status < 300) {
      const transformation = await this.transformationRepo.findOne({
        where: { id: endpoint.transformation.response },
      });
      if (transformation) {
        const transformed = await this.transformationService.transform(transformation, {
          body: result.data,
        });
        result.data = transformed.body;
      }
    }

    // Cache response
    if (endpoint.caching?.enabled && options.method === 'GET' && result.status >= 200 && result.status < 300) {
      await this.saveToCache(cacheKey, result, endpoint.caching.ttl_seconds || 300);
    }

    // Update call stats
    await this.endpointRepo.update(endpoint.id, {
      call_count: endpoint.call_count + 1,
      last_called_at: new Date(),
      error_count: result.status >= 400 ? endpoint.error_count + 1 : endpoint.error_count,
    });

    return { ...result, duration_ms: Date.now() - startTime, from_cache: false };
  }

  private async findEndpoint(
    method: HttpMethod,
    path: string,
    organizationId: string,
  ): Promise<ApiEndpointEntity | null> {
    const cacheKey = `${organizationId}:${method}:${path}`;
    if (this.routeCache.has(cacheKey)) {
      return this.routeCache.get(cacheKey)!;
    }

    // Try exact match first
    let endpoint = await this.endpointRepo.findOne({
      where: {
        organization_id: organizationId,
        method,
        path,
        is_active: true,
      },
    });

    if (!endpoint) {
      // Try pattern matching (e.g., /api/users/:id)
      const endpoints = await this.endpointRepo.find({
        where: {
          organization_id: organizationId,
          method,
          is_active: true,
        },
      });

      for (const ep of endpoints) {
        if (this.matchPath(ep.path, path)) {
          endpoint = ep;
          break;
        }
      }
    }

    if (endpoint) {
      this.routeCache.set(cacheKey, endpoint);
    }

    return endpoint;
  }

  private matchPath(pattern: string, path: string): boolean {
    const patternParts = pattern.split('/');
    const pathParts = path.split('/');

    if (patternParts.length !== pathParts.length) return false;

    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i].startsWith(':')) continue; // Parameter
      if (patternParts[i] !== pathParts[i]) return false;
    }

    return true;
  }

  private interpolatePath(template: string, params: Record<string, string>): string {
    return template.replace(/:(\w+)/g, (match, key) => params[key] || match);
  }

  private async checkRateLimit(endpoint: ApiEndpointEntity, organizationId: string): Promise<void> {
    if (!endpoint.rate_limit?.enabled) return;

    const limit = endpoint.rate_limit.requests_per_window || 100;
    const windowMs = endpoint.rate_limit.window_ms || 60000;

    // In a real implementation, this would use Redis or similar
    // For now, just log
    this.logger.debug(`Rate limit check for endpoint ${endpoint.id}: ${limit} req/${windowMs}ms`);
  }

  private async validateRequest(endpoint: ApiEndpointEntity, options: ApiCallOptions): Promise<void> {
    // Validate required path params
    const pathParams = this.extractPathParams(endpoint.path);
    for (const param of pathParams) {
      if (!options.pathParams?.[param]) {
        throw new Error(`Missing required path parameter: ${param}`);
      }
    }

    // Validate query params against schema
    if (endpoint.query_params) {
      // Schema validation would go here
    }

    // Validate body against schema
    if (endpoint.request_schema && options.body) {
      // Schema validation would go here
    }
  }

  private extractPathParams(path: string): string[] {
    const matches = path.match(/:(\w+)/g);
    return matches ? matches.map((m) => m.slice(1)) : [];
  }

  private async callExternalApi(
    endpoint: ApiEndpointEntity,
    options: { method: string; path: string; query?: any; body?: any; headers?: any },
  ): Promise<ApiCallResult> {
    // Get credentials if needed
    let credentials: CredentialEntity | undefined;
    if (endpoint.auth_config?.credential_id) {
      credentials = await this.credentialService.getCredentialById(endpoint.auth_config.credential_id);
    }

    // Use connector service to make the call
    if (endpoint.auth_config?.connector_id) {
      const connector = await this.connectorService.getConnector(endpoint.auth_config.connector_id);
      if (connector) {
        const result = await this.connectorService.callConnector(connector, {
          method: options.method,
          path: options.path,
          query: options.query,
          body: options.body,
          headers: options.headers,
          credentials,
        });
        return {
          status: result.status,
          data: result.data,
          headers: result.headers,
          duration_ms: result.duration_ms,
          from_cache: false,
        };
      }
    }

    // Direct HTTP call
    const baseUrl = endpoint.auth_config?.base_url || '';
    const url = `${baseUrl}${options.path}`.replace(/\/+/g, '/').replace(':/', '://');

    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'IndNetGlobal-API-Gateway/1.0',
      ...endpoint.headers,
      ...options.headers,
    };

    // Apply auth
    if (credentials) {
      await this.applyAuth(credentials, requestHeaders, endpoint.auth_config);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), endpoint.auth_config?.timeout || 30000);

    try {
      const response = await fetch(`${url}?${new URLSearchParams(options.query).toString()}`, {
        method: options.method,
        headers: requestHeaders,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      let data: any;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else if (contentType.includes('text/')) {
        data = await response.text();
      } else {
        data = await response.arrayBuffer();
      }

      return {
        status: response.status,
        data,
        headers: responseHeaders,
        duration_ms: 0, // Will be set by caller
        from_cache: false,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  private async callInternalApi(
    endpoint: ApiEndpointEntity,
    options: { method: string; path: string; query?: any; body?: any; headers?: any },
  ): Promise<ApiCallResult> {
    // Internal API calls would route to internal services
    // For now, return a simulated response
    return {
      status: 200,
      data: { message: 'Internal API call simulated', endpoint: endpoint.id },
      headers: {},
      duration_ms: 0,
      from_cache: false,
    };
  }

  private async applyAuth(
    credentials: CredentialEntity,
    headers: Record<string, string>,
    authConfig: Record<string, any>,
  ): Promise<void> {
    const decrypted = await this.credentialService.decrypt(credentials.encrypted_data);
    const authType = authConfig.auth_type || 'bearer';

    switch (authType) {
      case 'api_key':
        headers[authConfig.header_name || 'X-API-Key'] = decrypted.api_key || decrypted.key;
        break;
      case 'basic':
        if (decrypted.username && decrypted.password) {
          headers['Authorization'] = `Basic ${Buffer.from(`${decrypted.username}:${decrypted.password}`).toString('base64')}`;
        }
        break;
      case 'bearer':
        headers['Authorization'] = `Bearer ${decrypted.access_token || decrypted.token}`;
        break;
      case 'oauth2':
        headers['Authorization'] = `Bearer ${decrypted.access_token}`;
        break;
    }
  }

  private getCacheKey(endpoint: ApiEndpointEntity, options: ApiCallOptions): string {
    return `api:${endpoint.organization_id}:${endpoint.method}:${options.path}:${JSON.stringify(options.query)}:${JSON.stringify(options.body)}`;
  }

  private async getFromCache(key: string): Promise<ApiCallResult | null> {
    // In production, would use Redis
    return null;
  }

  private async saveToCache(key: string, result: ApiCallResult, ttl: number): Promise<void> {
    // In production, would use Redis
  }

  invalidateCache(pattern?: string): void {
    if (pattern) {
      // Invalidate specific patterns
    } else {
      this.routeCache.clear();
    }
  }
}