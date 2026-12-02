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
  SyncDirection,
} from '../entities';
import { BaseProviderAdapter, PaginatedResult, AuthResult, CreateEntityResult, UpdateEntityResult } from './base.adapter';

@Injectable()
export class ShopifyAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Shopify';
  protected readonly baseUrl = 'https://{shop_domain}/admin/api/{api_version}';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.PRODUCT,
      EntityType.CATEGORY,
      EntityType.CUSTOMER,
      EntityType.ORDER,
      EntityType.ORDER_ITEM,
      EntityType.INVENTORY,
      EntityType.LOCATION,
      EntityType.PRICE_LIST,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: true,
    },
    rateLimits: {
      requestsPerSecond: 2,
      requestsPerMinute: 60,
      requestsPerHour: 1000,
      burstAllowance: 10,
    },
    authType: 'bearer',
    paginationType: 'cursor',
    maxBatchSize: 250,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    // Shopify uses permanent access tokens
    if (!credentials.access_token) {
      throw new Error('Shopify access_token is required');
    }

    // Validate token by making a test request
    const testUrl = this.buildUrl('shop.json', { ...config, base_url: `https://${config.shop_domain}/admin/api/${config.api_version || '2024-01'}` });
    try {
      await firstValueFrom(this.httpService.get(testUrl, {
        headers: { 'X-Shopify-Access-Token': credentials.access_token },
      }));
    } catch (error) {
      throw new Error(`Shopify authentication failed: ${error.message}`);
    }

    return {
      accessToken: credentials.access_token,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
      tokenType: 'Bearer',
    };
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
      limit: Math.min(options.limit || 250, this.getMaxBatchSize()),
      ...filters,
    };

    if (options.cursor) {
      params.page_info = options.cursor;
    }

    if (options.since) {
      params.updated_at_min = options.since.toISOString();
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data[endpoint.replace('/', '')] || [];
    const linkHeader = response.headers.link;
    const nextCursor = this.extractNextCursor(linkHeader);

    return {
      data,
      nextCursor,
      hasMore: !!nextCursor,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const endpoint = this.getEntityEndpoint(entityType, true);
    const payload = this.buildCreatePayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const created = response.data[endpoint.split('/').pop()?.replace('s', '') || 'resource'];
    return { id: created.id.toString(), externalId: created.id.toString(), ...created };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const endpoint = `${this.getEntityEndpoint(entityType)}/${externalId}`;
    const payload = this.buildUpdatePayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('PUT', url, credentials, config, payload);

    const updated = response.data[endpoint.split('/').pop()?.replace('s', '') || 'resource'];
    return { id: updated.id.toString(), ...updated };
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
      await this.authenticate(config, credentials);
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
    const hmacHeader = headers['x-shopify-hmac-sha256'] || headers['X-Shopify-Hmac-Sha256'];
    const topic = headers['x-shopify-topic'] || headers['X-Shopify-Topic'];
    const shopDomain = headers['x-shopify-shop-domain'] || headers['X-Shopify-Shop-Domain'];

    if (!hmacHeader || !topic || !secret) {
      return null;
    }

    // Verify HMAC
    const calculatedHmac = crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(payload))
      .digest('base64');

    if (calculatedHmac !== hmacHeader) {
      throw new Error('Invalid Shopify webhook signature');
    }

    const [entityType, action] = this.parseTopic(topic);
    return {
      eventType: topic,
      entityType,
      entityId: payload.id?.toString() || payload.admin_graphql_api_id || '',
      action: action as 'create' | 'update' | 'delete',
      timestamp: new Date(payload.updated_at || payload.created_at || Date.now()),
      payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      [this.getEntityEndpoint(event.entityType).split('/').pop()?.replace('s', '') || 'resource']: event.payload,
    };
  }

  private getEntityEndpoint(entityType: EntityType, isCreate = false): string {
    const endpoints: Partial<Record<EntityType, string>> = {
      [EntityType.PRODUCT]: 'products',
      [EntityType.CATEGORY]: 'custom_collections',
      [EntityType.CUSTOMER]: 'customers',
      [EntityType.ORDER]: 'orders',
      [EntityType.ORDER_ITEM]: 'orders',
      [EntityType.INVENTORY]: 'inventory_items',
      [EntityType.LOCATION]: 'locations',
      [EntityType.PRICE_LIST]: 'price_rules',
      [EntityType.SUPPLIER]: 'vendors',
      [EntityType.INVOICE]: 'orders',
      [EntityType.PAYMENT]: 'transactions',
      [EntityType.SHIPMENT]: 'fulfillments',
      [EntityType.TAX_RATE]: 'tax_lines',
      [EntityType.CONTACT]: 'customers',
      [EntityType.LEAD]: 'customers',
      [EntityType.OPPORTUNITY]: 'orders',
      [EntityType.SUBSCRIPTION]: 'recurring_application_charges',
      [EntityType.CUSTOM]: 'custom',
    };

    return endpoints[entityType] || 'custom';
  }

  private buildCreatePayload(entityType: EntityType, data: Record<string, any>): any {
    const resourceName = this.getEntityEndpoint(entityType).split('/').pop()?.replace('s', '') || 'resource';
    return { [resourceName]: data };
  }

  private buildUpdatePayload(entityType: EntityType, data: Record<string, any>): any {
    return this.buildCreatePayload(entityType, data);
  }

  private extractNextCursor(linkHeader: string): string | undefined {
    if (!linkHeader) return undefined;
    const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
    if (match) {
      const url = new URL(match[1]);
      return url.searchParams.get('page_info') || undefined;
    }
    return undefined;
  }

  private parseTopic(topic: string): [EntityType, string] {
    const topicMap: Record<string, [EntityType, string]> = {
      'products/create': [EntityType.PRODUCT, 'create'],
      'products/update': [EntityType.PRODUCT, 'update'],
      'products/delete': [EntityType.PRODUCT, 'delete'],
      'customers/create': [EntityType.CUSTOMER, 'create'],
      'customers/update': [EntityType.CUSTOMER, 'update'],
      'customers/delete': [EntityType.CUSTOMER, 'delete'],
      'orders/create': [EntityType.ORDER, 'create'],
      'orders/update': [EntityType.ORDER, 'update'],
      'orders/delete': [EntityType.ORDER, 'delete'],
      'collections/create': [EntityType.CATEGORY, 'create'],
      'collections/update': [EntityType.CATEGORY, 'update'],
      'collections/delete': [EntityType.CATEGORY, 'delete'],
      'inventory_items/create': [EntityType.INVENTORY, 'create'],
      'inventory_items/update': [EntityType.INVENTORY, 'update'],
      'inventory_items/delete': [EntityType.INVENTORY, 'delete'],
    };

    return topicMap[topic] || [EntityType.CUSTOM, 'update'];
  }
}
