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
export class RazorpayAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Razorpay';
  protected readonly baseUrl = 'https://api.razorpay.com/v1';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.PAYMENT,
      EntityType.INVOICE,
      EntityType.CUSTOMER,
      EntityType.ORDER,
      EntityType.SUBSCRIPTION,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: false,
      webhook: true,
      bulk: false,
    },
    rateLimits: {
      requestsPerSecond: 100,
      requestsPerMinute: 1000,
      requestsPerHour: 100000,
      burstAllowance: 200,
    },
    authType: 'basic',
    paginationType: 'cursor',
    maxBatchSize: 100,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { key_id, key_secret } = credentials;
    if (!key_id || !key_secret) {
      throw new Error('Razorpay key_id and key_secret are required');
    }

    // Test authentication by fetching account details
    const auth = Buffer.from(`${key_id}:${key_secret}`).toString('base64');
    await firstValueFrom(this.httpService.get(`${this.baseUrl}/account`, {
      headers: { Authorization: `Basic ${auth}` },
    }));

    return {
      accessToken: auth,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      tokenType: 'Basic',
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
      count: Math.min(options.limit || 100, this.getMaxBatchSize()),
      ...filters,
    };

    if (options.cursor) {
      params.skip = parseInt(options.cursor, 10);
    }

    if (options.since) {
      params.from = Math.floor(options.since.getTime() / 1000);
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.items || response.data?.entity || [];
    const nextSkip = (parseInt(options.cursor || '0', 10)) + data.length;
    const hasMore = data.length === (options.limit || 100);

    return {
      data,
      nextCursor: hasMore ? nextSkip.toString() : undefined,
      hasMore,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const endpoint = this.getEndpoint(entityType);
    const payload = this.buildRazorpayPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    return { id: response.data.id, externalId: response.data.id, ...response.data };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const endpoint = `${this.getEndpoint(entityType)}/${externalId}`;
    const payload = this.buildRazorpayPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('PATCH', url, credentials, config, payload);

    return { id: externalId, ...response.data };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    // Razorpay doesn't support delete for most entities
    throw new Error('Delete not supported for Razorpay entities');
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
    const signature = headers['x-razorpay-signature'] || headers['X-Razorpay-Signature'];
    if (!signature || !secret) return null;

    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    if (expected !== signature) {
      throw new Error('Invalid Razorpay webhook signature');
    }

    return {
      eventType: payload.event || 'unknown',
      entityType: this.mapRazorpayEntityType(payload.payload?.entity),
      entityId: payload.payload?.payment?.entity?.id || payload.payload?.order?.entity?.id || payload.payload?.invoice?.entity?.id || '',
      action: this.mapRazorpayAction(payload.event),
      timestamp: new Date(payload.created_at * 1000 || Date.now()),
      payload: payload.payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      event: event.eventType,
      payload: event.payload,
    };
  }

  private getEndpoint(entityType: EntityType): string {
    const endpointMap: Partial<Record<EntityType, string>> = {
      [EntityType.PAYMENT]: 'payments',
      [EntityType.INVOICE]: 'invoices',
      [EntityType.CUSTOMER]: 'customers',
      [EntityType.ORDER]: 'orders',
      [EntityType.SUBSCRIPTION]: 'subscriptions',
      [EntityType.CUSTOM]: 'custom',
    };
    return endpointMap[entityType] || 'custom';
  }

  private buildRazorpayPayload(entityType: EntityType, data: Record<string, any>): any {
    const payload: Record<string, any> = {};

    for (const [key, value] of Object.entries(data)) {
      payload[key] = value;
    }

    return payload;
  }

  private mapRazorpayEntityType(entity: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'payment': EntityType.PAYMENT,
      'order': EntityType.ORDER,
      'invoice': EntityType.INVOICE,
      'customer': EntityType.CUSTOMER,
      'subscription': EntityType.SUBSCRIPTION,
      'refund': EntityType.PAYMENT,
    };
    return typeMap[entity] || EntityType.CUSTOM;
  }

  private mapRazorpayAction(event: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'payment.captured': 'create',
      'payment.failed': 'update',
      'payment.refunded': 'update',
      'order.paid': 'update',
      'invoice.paid': 'update',
      'invoice.expired': 'delete',
      'subscription.charged': 'create',
      'subscription.completed': 'update',
      'subscription.cancelled': 'delete',
    };
    return actionMap[event] || 'update';
  }
}
