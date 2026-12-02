import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

import {
  EntityType,
  ProviderCredentials,
  ProviderCapabilities,
  RateLimitConfig,
  WebhookEvent,
} from '../entities';
import { BaseProviderAdapter, PaginatedResult, AuthResult, CreateEntityResult, UpdateEntityResult } from './base.adapter';

export interface CustomAdapterConfig {
  baseUrl: string;
  authType: 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom';
  authConfig?: Record<string, any>;
  endpoints: Partial<Record<EntityType, { list: string; create: string; update: string; delete: string }>>;
  fieldMapping: Partial<Record<EntityType, Record<string, string>>>;
  pagination: {
    type: 'cursor' | 'offset' | 'page' | 'none';
    cursorParam?: string;
    limitParam?: string;
    pageParam?: string;
    offsetParam?: string;
  };
  rateLimits: RateLimitConfig;
  webhookSecretHeader?: string;
  webhookEventField?: string;
  webhookEntityField?: string;
  webhookActionField?: string;
  webhookIdField?: string;
  webhookTimestampField?: string;
}

@Injectable()
export class CustomAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Custom';
  protected readonly baseUrl = '';
  protected customConfig: CustomAdapterConfig;

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.PRODUCT,
      EntityType.CATEGORY,
      EntityType.CUSTOMER,
      EntityType.SUPPLIER,
      EntityType.ORDER,
      EntityType.ORDER_ITEM,
      EntityType.INVOICE,
      EntityType.PAYMENT,
      EntityType.SHIPMENT,
      EntityType.INVENTORY,
      EntityType.LOCATION,
      EntityType.PRICE_LIST,
      EntityType.TAX_RATE,
      EntityType.CONTACT,
      EntityType.LEAD,
      EntityType.OPPORTUNITY,
      EntityType.SUBSCRIPTION,
      EntityType.CUSTOM,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: false,
    },
    rateLimits: {
      requestsPerSecond: 10,
      requestsPerMinute: 60,
      requestsPerHour: 1000,
      burstAllowance: 20,
    },
    authType: 'bearer',
    paginationType: 'cursor',
    maxBatchSize: 100,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  configure(config: CustomAdapterConfig): void {
    this.customConfig = config;
    this.capabilities.rateLimits = config.rateLimits;
    this.capabilities.authType = config.authType;
    this.capabilities.paginationType = config.pagination.type;
    this.capabilities.maxBatchSize = config.rateLimits.requestsPerMinute; // Use as max batch
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    if (!this.customConfig) {
      throw new Error('Custom adapter not configured');
    }

    switch (this.customConfig.authType) {
      case 'bearer':
        if (!credentials.access_token) {
          throw new Error('Bearer token required');
        }
        return {
          accessToken: credentials.access_token,
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          tokenType: 'Bearer',
        };
      case 'api_key':
        if (!credentials.api_key) {
          throw new Error('API key required');
        }
        return {
          accessToken: credentials.api_key,
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          tokenType: 'ApiKey',
        };
      case 'basic':
        if (!credentials.username || !credentials.password) {
          throw new Error('Username and password required');
        }
        return {
          accessToken: Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64'),
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          tokenType: 'Basic',
        };
      case 'oauth2':
        if (!credentials.access_token && !credentials.refresh_token) {
          throw new Error('OAuth2 tokens required');
        }
        return {
          accessToken: credentials.access_token || '',
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          tokenType: 'Bearer',
          refreshToken: credentials.refresh_token,
        };
      case 'custom':
        // Custom auth - just pass credentials through
        return {
          accessToken: JSON.stringify(credentials),
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          tokenType: 'Custom',
        };
      default:
        throw new Error(`Unsupported auth type: ${this.customConfig.authType}`);
    }
  }

  protected buildHeaders(
    credentials: ProviderCredentials,
    config: Record<string, any>,
    additionalHeaders?: Record<string, string>
  ): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'IndNetGlobal-Integration/1.0',
      ...additionalHeaders,
    };

    if (!this.customConfig) return headers;

    switch (this.customConfig.authType) {
      case 'bearer':
        if (credentials.access_token) {
          headers.Authorization = `Bearer ${credentials.access_token}`;
        }
        break;
      case 'api_key':
        if (credentials.api_key) {
          const headerName = this.customConfig.authConfig?.apiKeyHeader || 'X-API-Key';
          headers[headerName] = credentials.api_key;
        }
        break;
      case 'basic':
        if (credentials.username && credentials.password) {
          headers.Authorization = `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`;
        }
        break;
      case 'oauth2':
        if (credentials.access_token) {
          headers.Authorization = `Bearer ${credentials.access_token}`;
        }
        break;
      case 'custom':
        // Custom headers from authConfig
        if (this.customConfig.authConfig?.headers) {
          Object.assign(headers, this.customConfig.authConfig.headers);
        }
        break;
    }

    return headers;
  }

  protected buildUrl(endpoint: string, config: Record<string, any>): string {
    if (!this.customConfig) return endpoint;
    const base = config.base_url || this.customConfig.baseUrl;
    return `${base.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;
  }

  async fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>> {
    if (!this.customConfig) {
      throw new Error('Custom adapter not configured');
    }

    const endpoint = this.customConfig.endpoints[entityType]?.list || this.customConfig.endpoints[EntityType.CUSTOM]?.list;
    if (!endpoint) {
      throw new Error(`No list endpoint configured for entity type: ${entityType}`);
    }

    const params: Record<string, any> = {
      ...filters,
    };

    // Handle pagination
    const pagination = this.customConfig.pagination;
    if (pagination.type === 'cursor' && options.cursor) {
      params[pagination.cursorParam || 'cursor'] = options.cursor;
    } else if (pagination.type === 'offset') {
      params[pagination.offsetParam || 'offset'] = parseInt(options.cursor || '0', 10);
      params[pagination.limitParam || 'limit'] = Math.min(options.limit || 100, this.capabilities.maxBatchSize);
    } else if (pagination.type === 'page') {
      params[pagination.pageParam || 'page'] = parseInt(options.cursor || '1', 10);
      params[pagination.limitParam || 'limit'] = Math.min(options.limit || 100, this.capabilities.maxBatchSize);
    }

    if (options.since) {
      params.updated_since = options.since.toISOString();
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = Array.isArray(response.data) ? response.data : (response.data?.data || response.data?.items || []);
    let nextCursor: string | undefined;
    let hasMore = false;

    if (pagination.type === 'cursor') {
      nextCursor = response.data?.next_cursor || response.data?.pagination?.next_cursor;
      hasMore = !!nextCursor;
    } else if (pagination.type === 'offset') {
      const offset = parseInt(options.cursor || '0', 10) + data.length;
      hasMore = data.length === (options.limit || 100);
      nextCursor = hasMore ? offset.toString() : undefined;
    } else if (pagination.type === 'page') {
      const page = parseInt(options.cursor || '1', 10);
      hasMore = data.length === (options.limit || 100);
      nextCursor = hasMore ? (page + 1).toString() : undefined;
    }

    return { data, nextCursor, hasMore };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    if (!this.customConfig) {
      throw new Error('Custom adapter not configured');
    }

    const endpoint = this.customConfig.endpoints[entityType]?.create || this.customConfig.endpoints[EntityType.CUSTOM]?.create;
    if (!endpoint) {
      throw new Error(`No create endpoint configured for entity type: ${entityType}`);
    }

    const payload = this.transformPayload(entityType, data, 'create');

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const id = this.extractId(response.data);
    return { id: id?.toString() || '', externalId: id?.toString() || '', ...response.data };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    if (!this.customConfig) {
      throw new Error('Custom adapter not configured');
    }

    let endpoint = this.customConfig.endpoints[entityType]?.update || this.customConfig.endpoints[EntityType.CUSTOM]?.update;
    if (!endpoint) {
      throw new Error(`No update endpoint configured for entity type: ${entityType}`);
    }

    // Replace placeholder in endpoint
    endpoint = endpoint.replace(':id', externalId).replace('{id}', externalId);

    const payload = this.transformPayload(entityType, data, 'update');

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('PUT', url, credentials, config, payload);

    return { id: externalId, ...response.data };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    if (!this.customConfig) {
      throw new Error('Custom adapter not configured');
    }

    let endpoint = this.customConfig.endpoints[entityType]?.delete || this.customConfig.endpoints[EntityType.CUSTOM]?.delete;
    if (!endpoint) {
      throw new Error(`No delete endpoint configured for entity type: ${entityType}`);
    }

    endpoint = endpoint.replace(':id', externalId).replace('{id}', externalId);

    const url = this.buildUrl(endpoint, config);
    await this.makeRequest('DELETE', url, credentials, config);
  }

  async testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean> {
    try {
      if (!this.customConfig) return false;
      await this.authenticate(config, credentials);
      const endpoint = this.customConfig.endpoints[EntityType.CUSTOM]?.list;
      if (endpoint) {
        const url = this.buildUrl(endpoint, config);
        await this.makeRequest('GET', url, credentials, config, undefined, { limit: 1 });
      }
      return true;
    } catch {
      return false;
    }
  }

  getSupportedEntities(): EntityType[] {
    return this.capabilities.supportedEntities;
  }

  getSupportedOperations() {
    return this.capabilities.supportedOperations;
  }

  getRateLimits(): RateLimitConfig {
    return this.capabilities.rateLimits;
  }

  getAuthType(): 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom' {
    return this.capabilities.authType;
  }

  getPaginationType(): 'cursor' | 'offset' | 'page' | 'none' {
    return this.capabilities.paginationType;
  }

  getMaxBatchSize(): number {
    return this.capabilities.maxBatchSize;
  }

  validateWebhook(payload: any, headers: Record<string, string>, secret: string): WebhookEvent | null {
    if (!this.customConfig) return null;

    // Verify signature if configured
    if (this.customConfig.webhookSecretHeader && secret) {
      const signature = headers[this.customConfig.webhookSecretHeader.toLowerCase()];
      if (!signature) return null;

      const crypto = require('crypto');
      const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
      if (expected !== signature.replace('sha256=', '')) {
        throw new Error('Invalid webhook signature');
      }
    }

    const eventField = this.customConfig.webhookEventField || 'event';
    const entityField = this.customConfig.webhookEntityField || 'entity';
    const actionField = this.customConfig.webhookActionField || 'action';
    const idField = this.customConfig.webhookIdField || 'id';
    const timestampField = this.customConfig.webhookTimestampField || 'timestamp';

    return {
      eventType: payload[eventField] || 'unknown',
      entityType: this.mapEntityType(payload[entityField]),
      entityId: payload[idField]?.toString() || '',
      action: this.mapAction(payload[actionField]),
      timestamp: payload[timestampField] ? new Date(payload[timestampField]) : new Date(),
      payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      event: event.eventType,
      entity: event.entityType,
      action: event.action,
      id: event.entityId,
      timestamp: event.timestamp.toISOString(),
      payload: event.payload,
    };
  }

  private transformPayload(entityType: EntityType, data: Record<string, any>, operation: 'create' | 'update'): any {
    if (!this.customConfig) return data;

    const fieldMapping = this.customConfig.fieldMapping[entityType] || {};
    const payload: Record<string, any> = {};

    for (const [internalKey, externalKey] of Object.entries(fieldMapping)) {
      if (data[internalKey] !== undefined) {
        payload[externalKey] = data[internalKey];
      }
    }

    // Pass through unmapped fields
    for (const [key, value] of Object.entries(data)) {
      if (!fieldMapping[key] && payload[key] === undefined) {
        payload[key] = value;
      }
    }

    return payload;
  }

  private extractId(data: any): string | undefined {
    return data?.id || data?.ID || data?.uuid || data?.uid || Object.values(data).find(v => typeof v === 'string' && v.length > 10) as string;
  }

  private mapEntityType(entity: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'product': EntityType.PRODUCT,
      'category': EntityType.CATEGORY,
      'customer': EntityType.CUSTOMER,
      'supplier': EntityType.SUPPLIER,
      'vendor': EntityType.SUPPLIER,
      'order': EntityType.ORDER,
      'invoice': EntityType.INVOICE,
      'payment': EntityType.PAYMENT,
      'shipment': EntityType.SHIPMENT,
      'inventory': EntityType.INVENTORY,
      'location': EntityType.LOCATION,
      'price_list': EntityType.PRICE_LIST,
      'tax_rate': EntityType.TAX_RATE,
      'contact': EntityType.CONTACT,
      'lead': EntityType.LEAD,
      'opportunity': EntityType.OPPORTUNITY,
      'subscription': EntityType.SUBSCRIPTION,
    };
    return typeMap[entity?.toLowerCase()] || EntityType.CUSTOM;
  }

  private mapAction(action: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'create': 'create',
      'created': 'create',
      'insert': 'create',
      'add': 'create',
      'update': 'update',
      'updated': 'update',
      'modify': 'update',
      'change': 'update',
      'delete': 'delete',
      'deleted': 'delete',
      'remove': 'delete',
      'destroy': 'delete',
    };
    return actionMap[action?.toLowerCase()] || 'update';
  }
}
