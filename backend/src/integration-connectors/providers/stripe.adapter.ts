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
export class StripeAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Stripe';
  protected readonly baseUrl = 'https://api.stripe.com/v1';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.PAYMENT,
      EntityType.INVOICE,
      EntityType.CUSTOMER,
      EntityType.SUBSCRIPTION,
      EntityType.PRODUCT,
      EntityType.PRICE_LIST,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: false,
    },
    rateLimits: {
      requestsPerSecond: 100,
      requestsPerMinute: 1000,
      requestsPerHour: 100000,
      burstAllowance: 200,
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

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { secret_key } = credentials;
    if (!secret_key) {
      throw new Error('Stripe secret_key is required');
    }

    // Test authentication by fetching account details
    await firstValueFrom(this.httpService.get(`${this.baseUrl}/account`, {
      headers: { Authorization: `Bearer ${secret_key}` },
    }));

    return {
      accessToken: secret_key,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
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
      limit: Math.min(options.limit || 100, this.getMaxBatchSize()),
      ...filters,
    };

    if (options.cursor) {
      params.starting_after = options.cursor;
    }

    if (options.since) {
      params.created = { gte: Math.floor(options.since.getTime() / 1000) };
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.data || [];
    const lastItem = data[data.length - 1];
    const hasMore = response.data?.has_more || false;

    return {
      data,
      nextCursor: hasMore && lastItem ? lastItem.id : undefined,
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
    const payload = this.buildStripePayload(entityType, data);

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
    const payload = this.buildStripePayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    return { id: externalId, ...response.data };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    const endpoint = `${this.getEndpoint(entityType)}/${externalId}`;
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
    const signature = headers['stripe-signature'] || headers['Stripe-Signature'];
    if (!signature || !secret) return null;

    // Parse Stripe signature header
    const elements = signature.split(',');
    let timestamp = '';
    let signatures: string[] = [];

    for (const element of elements) {
      const [key, value] = element.split('=');
      if (key === 't') timestamp = value;
      if (key === 'v1') signatures.push(value);
    }

    if (!timestamp || signatures.length === 0) return null;

    // Verify signature
    const signedPayload = `${timestamp}.${JSON.stringify(payload)}`;
    const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');

    if (!signatures.includes(expected)) {
      throw new Error('Invalid Stripe webhook signature');
    }

    return {
      eventType: payload.type || 'unknown',
      entityType: this.mapStripeEntityType(payload.data?.object?.object),
      entityId: payload.data?.object?.id || '',
      action: this.mapStripeAction(payload.type),
      timestamp: new Date(parseInt(timestamp, 10) * 1000),
      payload: payload.data?.object,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      id: `evt_${Date.now()}`,
      type: event.eventType,
      data: { object: event.payload },
      created: Math.floor(event.timestamp.getTime() / 1000),
    };
  }

  private getEndpoint(entityType: EntityType): string {
    const endpointMap: Partial<Record<EntityType, string>> = {
      [EntityType.PAYMENT]: 'payment_intents',
      [EntityType.INVOICE]: 'invoices',
      [EntityType.CUSTOMER]: 'customers',
      [EntityType.SUBSCRIPTION]: 'subscriptions',
      [EntityType.PRODUCT]: 'products',
      [EntityType.PRICE_LIST]: 'prices',
      [EntityType.ORDER]: 'checkout_sessions',
      [EntityType.CUSTOM]: 'custom',
    };
    return endpointMap[entityType] || 'custom';
  }

  private buildStripePayload(entityType: EntityType, data: Record<string, any>): any {
    const payload: Record<string, any> = {};

    for (const [key, value] of Object.entries(data)) {
      // Stripe uses snake_case
      const snakeKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
      payload[snakeKey] = value;
    }

    return payload;
  }

  private mapStripeEntityType(object: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'payment_intent': EntityType.PAYMENT,
      'charge': EntityType.PAYMENT,
      'invoice': EntityType.INVOICE,
      'customer': EntityType.CUSTOMER,
      'subscription': EntityType.SUBSCRIPTION,
      'product': EntityType.PRODUCT,
      'price': EntityType.PRICE_LIST,
      'checkout_session': EntityType.ORDER,
      'refund': EntityType.PAYMENT,
    };
    return typeMap[object] || EntityType.CUSTOM;
  }

  private mapStripeAction(eventType: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'payment_intent.succeeded': 'create',
      'payment_intent.payment_failed': 'update',
      'invoice.paid': 'update',
      'invoice.payment_failed': 'update',
      'customer.created': 'create',
      'customer.updated': 'update',
      'customer.deleted': 'delete',
      'subscription.created': 'create',
      'subscription.updated': 'update',
      'subscription.deleted': 'delete',
      'product.created': 'create',
      'product.updated': 'update',
      'product.deleted': 'delete',
    };
    return actionMap[eventType] || 'update';
  }
}
