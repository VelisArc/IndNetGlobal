import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  EntityType,
  ProviderCredentials,
  ProviderCapabilities,
  RateLimitConfig,
  WebhookEvent,
} from '../entities';
import { BaseProviderAdapter, PaginatedResult, AuthResult, CreateEntityResult, UpdateEntityResult } from './base.adapter';

@Injectable()
export class QuickBooksAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'QuickBooks Online';
  protected readonly baseUrl = 'https://{environment}.quickbooks.com/v3/company/{realmId}';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.CUSTOMER,
      EntityType.SUPPLIER,
      EntityType.PRODUCT,
      EntityType.CATEGORY,
      EntityType.INVOICE,
      EntityType.PAYMENT,
      EntityType.ORDER,
      EntityType.TAX_RATE,
      EntityType.LOCATION,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: false, // QB uses void/archive instead
      webhook: true,
      bulk: true,
    },
    rateLimits: {
      requestsPerSecond: 10,
      requestsPerMinute: 100,
      requestsPerHour: 5000,
      burstAllowance: 20,
    },
    authType: 'oauth2',
    paginationType: 'offset',
    maxBatchSize: 100,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { access_token, refresh_token, client_id, client_secret, realm_id, environment } = credentials;
    if (!access_token && !refresh_token) {
      throw new Error('QuickBooks access_token or refresh_token is required');
    }

    if (access_token) {
      return {
        accessToken: access_token,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
        tokenType: 'Bearer',
      };
    }

    if (refresh_token && client_id && client_secret) {
      const auth = Buffer.from(`${client_id}:${client_secret}`).toString('base64');
      const response = await firstValueFrom(this.httpService.post(
        'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token,
        }),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${auth}` } }
      ));

      return {
        accessToken: response.data.access_token,
        expiresAt: new Date(Date.now() + response.data.expires_in * 1000),
        tokenType: response.data.token_type,
        refreshToken: response.data.refresh_token || refresh_token,
      };
    }

    throw new Error('Invalid QuickBooks credentials');
  }

  protected buildUrl(endpoint: string, config: Record<string, any>): string {
    const { realm_id, environment = 'sandbox' } = config;
    const base = `https://${environment}.quickbooks.com/v3/company/${realm_id}`;
    return `${base}/${endpoint.replace(/^\//, '')}`;
  }

  async fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>> {
    const resourceName = this.getResourceName(entityType);
    const endpoint = `query`;
    const query = this.buildQBQuery(resourceName, filters, options.since, options.limit || 100, parseInt(options.cursor || '0', 10));

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, { query });

    const data = response.data?.QueryResponse?.[resourceName] || [];
    const startPosition = parseInt(options.cursor || '0', 10) + data.length;
    const hasMore = data.length === (options.limit || 100);

    return {
      data,
      nextCursor: hasMore ? startPosition.toString() : undefined,
      hasMore,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const resourceName = this.getResourceName(entityType);
    const endpoint = resourceName.toLowerCase();
    const payload = this.buildQBPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const created = response.data?.[resourceName];
    return { id: created?.Id?.toString() || '', externalId: created?.Id?.toString() || '', ...created };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const resourceName = this.getResourceName(entityType);
    const endpoint = resourceName.toLowerCase();
    const payload = this.buildQBPayload(entityType, data);

    // Need to fetch current entity first to get SyncToken
    const getUrl = this.buildUrl(`${endpoint}/${externalId}`, config);
    const getResponse = await this.makeRequest('GET', getUrl, credentials, config);
    const currentEntity = getResponse.data?.[resourceName];

    if (!currentEntity) {
      throw new Error(`Entity ${resourceName} with ID ${externalId} not found`);
    }

    payload.SyncToken = currentEntity.SyncToken;
    payload.Id = externalId;
    payload.sparse = true;

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const updated = response.data?.[resourceName];
    return { id: externalId, ...updated };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    // QuickBooks doesn't support hard delete for most entities
    // Would need to void/archive instead
    throw new Error('Hard delete not supported in QuickBooks. Use void/archive instead.');
  }

  async testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean> {
    try {
      const url = this.buildUrl('query', config);
      await this.makeRequest('GET', url, credentials, config, undefined, { query: 'SELECT COUNT(*) FROM Customer' });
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
    const signature = headers['intuit-signature'] || headers['Intuit-Signature'];
    if (!signature || !secret) return null;

    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('base64');
    if (expected !== signature) {
      throw new Error('Invalid QuickBooks webhook signature');
    }

    // QuickBooks webhook format
    const eventNotifications = payload.eventNotifications || [];
    if (eventNotifications.length === 0) return null;

    const event = eventNotifications[0].dataChangeEvent?.entities?.[0];
    if (!event) return null;

    return {
      eventType: `${event.name}.${event.changeType}`,
      entityType: this.mapQBEntityType(event.name),
      entityId: event.id?.toString() || '',
      action: this.mapQBAction(event.changeType),
      timestamp: new Date(event.timeStamp || Date.now()),
      payload: event,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      eventNotifications: [{
        realmId: 'realmId',
        dataChangeEvent: {
          entities: [{
            name: event.entityType,
            id: event.entityId,
            changeType: event.action.toUpperCase(),
            timeStamp: event.timestamp.toISOString(),
          }],
        },
      }],
    };
  }

  private getResourceName(entityType: EntityType): string {
    const resourceMap: Partial<Record<EntityType, string>> = {
      [EntityType.CUSTOMER]: 'Customer',
      [EntityType.SUPPLIER]: 'Vendor',
      [EntityType.PRODUCT]: 'Item',
      [EntityType.CATEGORY]: 'Item',
      [EntityType.INVOICE]: 'Invoice',
      [EntityType.PAYMENT]: 'Payment',
      [EntityType.ORDER]: 'SalesReceipt',
      [EntityType.TAX_RATE]: 'TaxRate',
      [EntityType.LOCATION]: 'Location',
      [EntityType.CUSTOM]: 'CustomObject',
    };

    return resourceMap[entityType] || 'CustomObject';
  }

  private buildQBQuery(resourceName: string, filters: Record<string, any>, since?: Date, maxResults: number = 100, startPosition: number = 0): string {
    let query = `SELECT * FROM ${resourceName}`;
    const whereClauses: string[] = [];

    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null) {
        if (typeof value === 'string') {
          whereClauses.push(`${key} = '${value.replace(/'/g, "\\'")}'`);
        } else {
          whereClauses.push(`${key} = ${value}`);
        }
      }
    }

    if (since) {
      whereClauses.push(`MetaData.CreateTime > '${since.toISOString()}'`);
    }

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    query += ` MAXRESULTS ${maxResults} STARTPOSITION ${startPosition + 1}`;
    return query;
  }

  private buildQBPayload(entityType: EntityType, data: Record<string, any>): any {
    const payload: Record<string, any> = {};

    for (const [key, value] of Object.entries(data)) {
      // QB uses PascalCase for fields
      const qbKey = key.charAt(0).toUpperCase() + key.slice(1);
      payload[qbKey] = value;
    }

    return payload;
  }

  private mapQBEntityType(entityName: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'Customer': EntityType.CUSTOMER,
      'Vendor': EntityType.SUPPLIER,
      'Item': EntityType.PRODUCT,
      'Invoice': EntityType.INVOICE,
      'Payment': EntityType.PAYMENT,
      'SalesReceipt': EntityType.ORDER,
      'TaxRate': EntityType.TAX_RATE,
      'Location': EntityType.LOCATION,
    };
    return typeMap[entityName] || EntityType.CUSTOM;
  }

  private mapQBAction(changeType: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'CREATE': 'create',
      'UPDATE': 'update',
      'DELETE': 'delete',
      'VOID': 'delete',
    };
    return actionMap[changeType?.toUpperCase()] || 'update';
  }
}
