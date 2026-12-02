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

@Injectable()
export class ShiprocketAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Shiprocket';
  protected readonly baseUrl = 'https://apiv2.shiprocket.in/v1/external';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.SHIPMENT,
      EntityType.ORDER,
      EntityType.LOCATION,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: false,
      webhook: true,
      bulk: false,
    },
    rateLimits: {
      requestsPerSecond: 5,
      requestsPerMinute: 60,
      requestsPerHour: 1000,
      burstAllowance: 10,
    },
    authType: 'bearer',
    paginationType: 'page',
    maxBatchSize: 100,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { email, password } = credentials;
    if (!email || !password) {
      throw new Error('Shiprocket email and password are required');
    }

    const response = await firstValueFrom(this.httpService.post(
      `${this.baseUrl}/auth/login`,
      { email, password },
      { headers: { 'Content-Type': 'application/json' } }
    ));

    return {
      accessToken: response.data.token,
      expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // 10 days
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
    const endpoint = this.getEndpoint(entityType);
    const params: Record<string, any> = {
      page: parseInt(options.cursor || '1', 10),
      per_page: Math.min(options.limit || 100, this.getMaxBatchSize()),
      ...filters,
    };

    if (options.since) {
      params.created_at_start = options.since.toISOString().split('T')[0];
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.data || [];
    const currentPage = parseInt(options.cursor || '1', 10);
    const hasMore = response.data?.last_page > currentPage;

    return {
      data,
      nextCursor: hasMore ? (currentPage + 1).toString() : undefined,
      hasMore,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const endpoint = this.getCreateEndpoint(entityType);
    const payload = this.buildShiprocketPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const created = response.data;
    return { id: created?.shipment_id?.toString() || created?.order_id?.toString() || '', externalId: created?.shipment_id?.toString() || created?.order_id?.toString() || '', ...created };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const endpoint = `${this.getEndpoint(entityType)}/${externalId}`;
    const payload = this.buildShiprocketPayload(entityType, data);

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
    // Shiprocket doesn't support delete for orders/shipments
    throw new Error('Delete not supported for Shiprocket orders/shipments');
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
    // Shiprocket webhook validation
    const signature = headers['x-shiprocket-signature'] || headers['X-Shiprocket-Signature'];
    if (!signature || !secret) return null;

    const crypto = require('crypto');
    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    if (expected !== signature) {
      throw new Error('Invalid Shiprocket webhook signature');
    }

    return {
      eventType: payload.event || 'unknown',
      entityType: EntityType.SHIPMENT,
      entityId: payload.shipment_id?.toString() || payload.order_id?.toString() || '',
      action: this.mapShiprocketAction(payload.event),
      timestamp: new Date(payload.timestamp || Date.now()),
      payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      event: event.eventType,
      shipment_id: event.entityId,
      timestamp: event.timestamp.toISOString(),
      payload: event.payload,
    };
  }

  private getEndpoint(entityType: EntityType): string {
    const endpointMap: Partial<Record<EntityType, string>> = {
      [EntityType.SHIPMENT]: 'shipments',
      [EntityType.ORDER]: 'orders',
      [EntityType.LOCATION]: 'settings/pickup-locations',
      [EntityType.CUSTOM]: 'custom',
    };
    return endpointMap[entityType] || 'custom';
  }

  private getCreateEndpoint(entityType: EntityType): string {
    const endpointMap: Partial<Record<EntityType, string>> = {
      [EntityType.SHIPMENT]: 'orders/create/adhoc',
      [EntityType.ORDER]: 'orders/create/adhoc',
      [EntityType.LOCATION]: 'settings/pickup-locations',
      [EntityType.CUSTOM]: 'custom',
    };
    return endpointMap[entityType] || 'custom';
  }

  private buildShiprocketPayload(entityType: EntityType, data: Record<string, any>): any {
    const payload: Record<string, any> = {};

    for (const [key, value] of Object.entries(data)) {
      // Convert camelCase to snake_case for Shiprocket
      const snakeKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
      payload[snakeKey] = value;
    }

    return payload;
  }

  private mapShiprocketAction(event: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'SHIPMENT_CREATED': 'create',
      'SHIPMENT_PICKED_UP': 'update',
      'SHIPMENT_IN_TRANSIT': 'update',
      'SHIPMENT_OUT_FOR_DELIVERY': 'update',
      'SHIPMENT_DELIVERED': 'update',
      'SHIPMENT_RTO_INITIATED': 'update',
      'SHIPMENT_RTO_DELIVERED': 'update',
      'SHIPMENT_CANCELLED': 'delete',
      'ORDER_CREATED': 'create',
      'ORDER_PROCESSING': 'update',
      'ORDER_SHIPPED': 'update',
      'ORDER_CANCELLED': 'delete',
    };
    return actionMap[event?.toUpperCase()] || 'update';
  }
}
