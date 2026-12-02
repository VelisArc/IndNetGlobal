import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosRequestConfig, AxiosResponse } from 'axios';

import {
  EntityType,
  SyncDirection,
  ProviderCredentials,
  FieldMapping,
  FieldMappingRule,
  SyncConfig,
  ProviderCapabilities,
  RateLimitConfig,
  WebhookEvent,
} from '../entities';

export interface AuthResult {
  accessToken: string;
  expiresAt: Date;
  refreshToken?: string;
  tokenType?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  nextCursor?: string;
  nextPage?: number;
  hasMore: boolean;
  totalCount?: number;
}

export interface SyncResult {
  success: boolean;
  recordsProcessed: number;
  recordsSucceeded: number;
  recordsFailed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsDeleted: number;
  recordsSkipped: number;
  errors: Array<{ entity: EntityType; recordId: string; error: string }>;
  durationMs: number;
}

export interface CreateEntityResult {
  id: string;
  externalId?: string;
  [key: string]: any;
}

export interface UpdateEntityResult {
  id: string;
  [key: string]: any;
}

export abstract class BaseProviderAdapter {
  protected abstract readonly providerName: string;
  protected abstract readonly baseUrl: string;
  protected abstract readonly capabilities: ProviderCapabilities;

  constructor(
    protected readonly httpService: HttpService,
    protected readonly configService: ConfigService,
  ) {}

  /**
   * Full capability descriptor in one call. The registry, the connector
   * catalogue and the marketplace listing all describe an adapter through this
   * shape, so every provider inherits it from the base class instead of
   * re-implementing it.
   */
  getCapabilities(): ProviderCapabilities {
    return this.capabilities;
  }

  abstract authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult>;
  abstract fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>>;
  abstract createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult>;
  abstract updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult>;
  abstract deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void>;
  abstract testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean>;
  abstract getSupportedEntities(): EntityType[];
  abstract getSupportedOperations(): ProviderCapabilities['supportedOperations'];
  abstract getRateLimits(): RateLimitConfig;
  abstract getAuthType(): 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom';
  abstract getPaginationType(): 'cursor' | 'offset' | 'page' | 'none';
  abstract getMaxBatchSize(): number;
  abstract validateWebhook(payload: any, headers: Record<string, string>, secret: string): WebhookEvent | null;
  abstract buildWebhookPayload(event: WebhookEvent): any;

  protected async makeRequest<T = Record<string, any>>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    credentials: ProviderCredentials,
    config: Record<string, any>,
    data?: any,
    params?: Record<string, any>,
    headers?: Record<string, string>
  ): Promise<AxiosResponse<T>> {
    const requestConfig: AxiosRequestConfig = {
      method,
      url: this.buildUrl(url, config),
      data,
      params,
      headers: this.buildHeaders(credentials, config, headers),
      timeout: 30000,
    };

    return firstValueFrom(this.httpService.request<T>(requestConfig));
  }

  protected buildUrl(endpoint: string, config: Record<string, any>): string {
    const base = config.base_url || this.baseUrl;
    return `${base.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;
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

    switch (this.getAuthType()) {
      case 'bearer':
        if (credentials.access_token) {
          headers.Authorization = `Bearer ${credentials.access_token}`;
        }
        break;
      case 'api_key':
        if (credentials.api_key) {
          const headerName = config.api_key_header || 'X-API-Key';
          headers[headerName] = credentials.api_key;
        }
        break;
      case 'basic':
        if (credentials.username && credentials.password) {
          const auth = Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64');
          headers.Authorization = `Basic ${auth}`;
        }
        break;
      case 'oauth2':
        if (credentials.access_token) {
          headers.Authorization = `Bearer ${credentials.access_token}`;
        }
        break;
    }

    return headers;
  }

  protected extractField(obj: any, path: string): any {
    if (!obj) return undefined;
    return path.split('.').reduce((current, key) => {
      if (current === null || current === undefined) return undefined;
      const arrayMatch = key.match(/^(.+)\[(\d+)\]$/);
      if (arrayMatch) {
        const arr = current[arrayMatch[1]];
        if (Array.isArray(arr)) return arr[parseInt(arrayMatch[2])];
        return undefined;
      }
      return current[key];
    }, obj);
  }

  protected applyFieldMapping(externalEntity: any, mapping: FieldMapping, entityType: EntityType): Record<string, any> {
    const result: Record<string, any> = {};
    const entityMapping = mapping[entityType];
    if (!entityMapping) return result;

    for (const [internalField, mappingRule] of Object.entries(entityMapping)) {
      if (typeof mappingRule === 'string') {
        result[internalField] = this.extractField(externalEntity, mappingRule);
      } else if (mappingRule && typeof mappingRule === 'object') {
        const value = this.extractField(externalEntity, mappingRule.path);
        if (value !== undefined && value !== null) {
          result[internalField] = this.applyTransform(value, mappingRule);
        } else if (mappingRule.defaultValue !== undefined) {
          result[internalField] = mappingRule.defaultValue;
        }
      }
    }

    return result;
  }

  protected applyTransform(value: any, rule: FieldMappingRule): any {
    if (!rule.transform) return value;

    switch (rule.transform) {
      case 'uppercase':
        return String(value).toUpperCase();
      case 'lowercase':
        return String(value).toLowerCase();
      case 'trim':
        return String(value).trim();
      case 'date_iso':
        return new Date(value).toISOString();
      case 'date_unix':
        return Math.floor(new Date(value).getTime() / 1000);
      case 'number':
        return Number(value);
      case 'boolean':
        return Boolean(value);
      case 'json':
        return typeof value === 'string' ? JSON.parse(value) : value;
      case 'custom':
        if (rule.customTransform) {
          try {
            return new Function('value', `return ${rule.customTransform}`)(value);
          } catch {
            return value;
          }
        }
        return value;
      default:
        return value;
    }
  }

  protected mapInternalToExternal(internalEntity: any, mapping: FieldMapping, entityType: EntityType): Record<string, any> {
    const result: Record<string, any> = {};
    const entityMapping = mapping[entityType];
    if (!entityMapping) return result;

    for (const [internalField, mappingRule] of Object.entries(entityMapping)) {
      if (typeof mappingRule === 'string') {
        result[mappingRule] = internalEntity[internalField];
      } else if (mappingRule && typeof mappingRule === 'object') {
        result[mappingRule.path] = internalEntity[internalField];
      }
    }

    return result;
  }

  protected calculateChecksum(data: Record<string, any>): string {
    const crypto = require('crypto');
    const sorted = Object.keys(data)
      .sort()
      .reduce((acc, key) => {
        acc[key] = data[key];
        return acc;
      }, {} as Record<string, any>);
    return crypto.createHash('sha256').update(JSON.stringify(sorted)).digest('hex');
  }

  protected sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  protected async retryWithBackoff<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    initialDelayMs: number = 1000,
    backoffMultiplier: number = 2
  ): Promise<T> {
    let lastError: Error;
    let delay = initialDelayMs;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        if (attempt < maxRetries) {
          await this.sleep(delay);
          delay *= backoffMultiplier;
        }
      }
    }

    throw lastError!;
  }
}
