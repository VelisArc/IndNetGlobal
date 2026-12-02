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
export class NetSuiteAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Oracle NetSuite';
  protected readonly baseUrl = 'https://{account_id}.suitetalk.api.netsuite.com/services/rest/record/v1';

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
      EntityType.INVENTORY,
      EntityType.LOCATION,
      EntityType.PRICE_LIST,
      EntityType.TAX_RATE,
      EntityType.SHIPMENT,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: true,
    },
    rateLimits: {
      requestsPerSecond: 5,
      requestsPerMinute: 100,
      requestsPerHour: 5000,
      burstAllowance: 10,
    },
    authType: 'oauth2',
    paginationType: 'offset',
    maxBatchSize: 1000,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { consumer_key, consumer_secret, token_id, token_secret, account_id } = credentials;
    if (!consumer_key || !consumer_secret || !token_id || !token_secret || !account_id) {
      throw new Error('NetSuite OAuth1 credentials (consumer_key, consumer_secret, token_id, token_secret, account_id) are required');
    }

    // NetSuite uses OAuth 1.0a - token is already provided
    return {
      accessToken: '', // Not used for OAuth1
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      tokenType: 'OAuth1',
    };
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

    // Build OAuth 1.0a signature
    const { consumer_key, consumer_secret, token_id, token_secret } = credentials;
    const method = 'GET'; // Will be overridden by actual method
    const url = this.buildUrl('', config);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = crypto.randomBytes(16).toString('hex');

    const params: Record<string, string> = {
      oauth_consumer_key: consumer_key,
      oauth_token: token_id,
      oauth_signature_method: 'HMAC-SHA256',
      oauth_timestamp: timestamp,
      oauth_nonce: nonce,
      oauth_version: '1.0',
    };

    const signature = this.buildOAuth1Signature(method, url, params, consumer_secret, token_secret);
    params.oauth_signature = signature;

    const authHeader = 'OAuth ' + Object.entries(params)
      .map(([k, v]) => `${k}="${encodeURIComponent(v)}"`)
      .join(', ');

    headers.Authorization = authHeader;

    return headers;
  }

  private buildOAuth1Signature(
    method: string,
    url: string,
    params: Record<string, string>,
    consumerSecret: string,
    tokenSecret: string
  ): string {
    const sortedParams = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    const baseString = `${method.toUpperCase()}&${encodeURIComponent(url)}&${encodeURIComponent(sortedParams)}`;
    const signingKey = `${encodeURIComponent(consumerSecret)}&${encodeURIComponent(tokenSecret)}`;

    return crypto.createHmac('sha256', signingKey).update(baseString).digest('base64');
  }

  async fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>> {
    const endpoint = this.getEntityEndpoint(entityType);
    const params: Record<string, any> = {
      limit: Math.min(options.limit || 1000, this.getMaxBatchSize()),
      offset: parseInt(options.cursor || '0', 10),
      ...filters,
    };

    if (options.since) {
      params.lastModifiedDate = `>${options.since.toISOString()}`;
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.items || [];
    const nextOffset = parseInt(options.cursor || '0', 10) + data.length;
    const hasMore = data.length === (options.limit || 1000) && response.data?.hasMore;

    return {
      data,
      nextCursor: hasMore ? nextOffset.toString() : undefined,
      hasMore,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const endpoint = this.getEntityEndpoint(entityType);
    const payload = this.buildNetSuitePayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const created = response.data;
    return { id: created.id?.toString() || '', externalId: created.id?.toString() || '', ...created };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const endpoint = `${this.getEntityEndpoint(entityType)}/${externalId}`;
    const payload = this.buildNetSuitePayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('PATCH', url, credentials, config, payload);

    const updated = response.data;
    return { id: externalId, ...updated };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    const endpoint = `${this.getEntityEndpoint(entityType)}/${externalId}`;
    const url = this.buildUrl(endpoint, config);
    await this.makeRequest('DELETE', url, credentials, config);
  }

  async testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean> {
    try {
      const endpoint = 'customrecord'; // Test endpoint
      const url = this.buildUrl(endpoint, config);
      await this.makeRequest('GET', url, credentials, config, undefined, { limit: 1 });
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
    // NetSuite webhook validation
    const signature = headers['x-netsuite-signature'] || headers['X-NetSuite-Signature'];
    if (!signature || !secret) return null;

    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    if (expected !== signature) {
      throw new Error('Invalid NetSuite webhook signature');
    }

    return {
      eventType: payload.eventType || 'unknown',
      entityType: this.mapNetSuiteRecordType(payload.recordType),
      entityId: payload.recordId?.toString() || '',
      action: payload.action?.toLowerCase() as 'create' | 'update' | 'delete' || 'update',
      timestamp: new Date(payload.timestamp || Date.now()),
      payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      recordType: event.entityType,
      recordId: event.entityId,
      action: event.action,
      timestamp: event.timestamp.toISOString(),
      payload: event.payload,
    };
  }

  private getEntityEndpoint(entityType: EntityType): string {
    const endpoints: Partial<Record<EntityType, string>> = {
      [EntityType.PRODUCT]: 'item',
      [EntityType.CATEGORY]: 'itemCategory',
      [EntityType.CUSTOMER]: 'customer',
      [EntityType.SUPPLIER]: 'vendor',
      [EntityType.ORDER]: 'salesOrder',
      [EntityType.ORDER_ITEM]: 'salesOrder',
      [EntityType.INVOICE]: 'invoice',
      [EntityType.PAYMENT]: 'customerPayment',
      [EntityType.INVENTORY]: 'inventoryItem',
      [EntityType.LOCATION]: 'location',
      [EntityType.PRICE_LIST]: 'priceLevel',
      [EntityType.TAX_RATE]: 'taxItem',
      [EntityType.SHIPMENT]: 'itemFulfillment',
      [EntityType.CONTACT]: 'contact',
      [EntityType.LEAD]: 'lead',
      [EntityType.OPPORTUNITY]: 'opportunity',
      [EntityType.SUBSCRIPTION]: 'subscription',
      [EntityType.CUSTOM]: 'customRecord',
    };

    return endpoints[entityType] || 'customRecord';
  }

  private buildNetSuitePayload(entityType: EntityType, data: Record<string, any>): any {
    // Convert to NetSuite field format
    const payload: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      // NetSuite uses camelCase for custom fields, standard fields vary
      payload[key] = value;
    }
    return payload;
  }

  private mapNetSuiteRecordType(recordType: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'inventoryItem': EntityType.PRODUCT,
      'nonInventoryItem': EntityType.PRODUCT,
      'serviceItem': EntityType.PRODUCT,
      'itemGroup': EntityType.PRODUCT,
      'customer': EntityType.CUSTOMER,
      'vendor': EntityType.SUPPLIER,
      'salesOrder': EntityType.ORDER,
      'purchaseOrder': EntityType.ORDER,
      'invoice': EntityType.INVOICE,
      'customerPayment': EntityType.PAYMENT,
      'itemFulfillment': EntityType.SHIPMENT,
      'itemReceipt': EntityType.SHIPMENT,
      'location': EntityType.LOCATION,
    };

    return typeMap[recordType] || EntityType.CUSTOM;
  }
}
