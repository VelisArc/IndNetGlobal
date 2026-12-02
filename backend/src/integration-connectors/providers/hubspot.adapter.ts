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
export class HubSpotAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'HubSpot';
  protected readonly baseUrl = 'https://api.hubapi.com/crm/v3';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.CUSTOMER,
      EntityType.CONTACT,
      EntityType.LEAD,
      EntityType.OPPORTUNITY,
      EntityType.ORDER,
      EntityType.PRODUCT,
      EntityType.CATEGORY,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: true,
    },
    rateLimits: {
      requestsPerSecond: 10,
      requestsPerMinute: 100,
      requestsPerHour: 10000,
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

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { access_token, refresh_token, client_id, client_secret } = credentials;
    if (!access_token && !refresh_token) {
      throw new Error('HubSpot access_token or refresh_token is required');
    }

    if (access_token) {
      // Validate access token
      try {
        await firstValueFrom(this.httpService.get('https://api.hubapi.com/oauth/v1/access-tokens/' + access_token));
        return {
          accessToken: access_token,
          expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000), // 6 hours
          tokenType: 'Bearer',
        };
      } catch {
        // Token expired, try refresh
      }
    }

    if (refresh_token && client_id && client_secret) {
      const response = await firstValueFrom(this.httpService.post(
        'https://api.hubapi.com/oauth/v1/token',
        new URLSearchParams({
          grant_type: 'refresh_token',
          client_id,
          client_secret,
          refresh_token,
        }),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
      ));

      return {
        accessToken: response.data.access_token,
        expiresAt: new Date(Date.now() + response.data.expires_in * 1000),
        tokenType: response.data.token_type,
        refreshToken: response.data.refresh_token || refresh_token,
      };
    }

    throw new Error('Invalid HubSpot credentials');
  }

  async fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>> {
    const objectType = this.getObjectType(entityType);
    const properties = this.getDefaultProperties(entityType);
    const endpoint = `objects/${objectType}`;

    const params: Record<string, any> = {
      limit: Math.min(options.limit || 100, this.getMaxBatchSize()),
      properties: properties.join(','),
      archived: false,
    };

    if (options.cursor) {
      params.after = options.cursor;
    }

    // Build filter groups for HubSpot search API
    const filterGroups = this.buildFilterGroups(filters, options.since);
    if (filterGroups.length > 0) {
      // Use search API for filtered queries
      const searchUrl = this.buildUrl(`${endpoint}/search`, config);
      const searchBody = {
        filterGroups,
        properties,
        limit: params.limit,
        after: params.after,
      };

      const response = await this.makeRequest('POST', searchUrl, credentials, config, searchBody);
      const data = response.data?.results || [];
      const nextCursor = response.data?.paging?.next?.after;

      return {
        data,
        nextCursor,
        hasMore: !!nextCursor,
      };
    }

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.results || [];
    const nextCursor = response.data?.paging?.next?.after;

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
    const objectType = this.getObjectType(entityType);
    const endpoint = `objects/${objectType}`;
    const payload = { properties: this.mapToHubSpotProperties(entityType, data) };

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
    const objectType = this.getObjectType(entityType);
    const endpoint = `objects/${objectType}/${externalId}`;
    const payload = { properties: this.mapToHubSpotProperties(entityType, data) };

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
    const objectType = this.getObjectType(entityType);
    const endpoint = `objects/${objectType}/${externalId}`;
    const url = this.buildUrl(endpoint, config);
    await this.makeRequest('DELETE', url, credentials, config);
  }

  async testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean> {
    try {
      const auth = await this.authenticate(config, credentials);
      const url = this.buildUrl('objects/contacts', config);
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
    const signature = headers['x-hubspot-signature'] || headers['X-HubSpot-Signature'];
    if (!signature || !secret) return null;

    // HubSpot uses HMAC-SHA256 with the app secret
    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    const provided = signature.replace('sha256=', '');
    if (expected !== provided) {
      throw new Error('Invalid HubSpot webhook signature');
    }

    // HubSpot webhook format
    const events = payload.events || [];
    if (events.length === 0) return null;

    const event = events[0];
    return {
      eventType: `${event.objectType}.${event.changeType}`,
      entityType: this.mapHubSpotObjectType(event.objectType),
      entityId: event.objectId?.toString() || '',
      action: this.mapHubSpotAction(event.changeType),
      timestamp: new Date(event.occurredAt || Date.now()),
      payload: event,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      events: [{
        objectType: event.entityType,
        objectId: event.entityId,
        changeType: event.action,
        occurredAt: event.timestamp.toISOString(),
      }],
    };
  }

  private getObjectType(entityType: EntityType): string {
    const objectMap: Partial<Record<EntityType, string>> = {
      [EntityType.CUSTOMER]: 'companies',
      [EntityType.CONTACT]: 'contacts',
      [EntityType.LEAD]: 'contacts',
      [EntityType.OPPORTUNITY]: 'deals',
      [EntityType.ORDER]: 'deals',
      [EntityType.PRODUCT]: 'products',
      [EntityType.CATEGORY]: 'products',
      [EntityType.SUPPLIER]: 'companies',
      [EntityType.CUSTOM]: 'custom_objects',
    };

    return objectMap[entityType] || 'custom_objects';
  }

  private getDefaultProperties(entityType: EntityType): string[] {
    const propertiesMap: Partial<Record<EntityType, string[]>> = {
      [EntityType.CUSTOMER]: ['name', 'domain', 'phone', 'address', 'city', 'state', 'zip', 'country', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.CONTACT]: ['firstname', 'lastname', 'email', 'phone', 'company', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.LEAD]: ['firstname', 'lastname', 'email', 'phone', 'company', 'lifecyclestage', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.OPPORTUNITY]: ['dealname', 'amount', 'dealstage', 'pipeline', 'closedate', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.ORDER]: ['dealname', 'amount', 'dealstage', 'pipeline', 'closedate', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.PRODUCT]: ['name', 'description', 'price', 'hs_sku', 'hs_product_type', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.CATEGORY]: ['name', 'description', 'hs_product_type', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.SUPPLIER]: ['name', 'domain', 'phone', 'address', 'city', 'state', 'zip', 'country', 'createdate', 'hs_lastmodifieddate'],
      [EntityType.CUSTOM]: ['name', 'createdate', 'hs_lastmodifieddate'],
    };

    return propertiesMap[entityType] || ['name', 'createdate', 'hs_lastmodifieddate'];
  }

  private buildFilterGroups(filters: Record<string, any>, since?: Date): any[] {
    const filters_array = [];

    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null) {
        filters_array.push({
          filters: [{
            propertyName: key,
            operator: 'EQ',
            value: value,
          }],
        });
      }
    }

    if (since) {
      filters_array.push({
        filters: [{
          propertyName: 'hs_lastmodifieddate',
          operator: 'GTE',
          value: since.getTime(),
        }],
      });
    }

    return filters_array;
  }

  private mapToHubSpotProperties(entityType: EntityType, data: Record<string, any>): Record<string, any> {
    const propertyMap: Partial<Record<EntityType, Record<string, string>>> = {
      [EntityType.CUSTOMER]: {
        name: 'name',
        domain: 'domain',
        phone: 'phone',
        address: 'address',
        city: 'city',
        state: 'state',
        zip: 'zip',
        country: 'country',
      },
      [EntityType.CONTACT]: {
        firstName: 'firstname',
        lastName: 'lastname',
        email: 'email',
        phone: 'phone',
        company: 'company',
      },
      [EntityType.LEAD]: {
        firstName: 'firstname',
        lastName: 'lastname',
        email: 'email',
        phone: 'phone',
        company: 'company',
        lifecycleStage: 'lifecyclestage',
      },
      [EntityType.OPPORTUNITY]: {
        name: 'dealname',
        amount: 'amount',
        stage: 'dealstage',
        pipeline: 'pipeline',
        closeDate: 'closedate',
      },
      [EntityType.PRODUCT]: {
        name: 'name',
        description: 'description',
        price: 'price',
        sku: 'hs_sku',
        type: 'hs_product_type',
      },
      [EntityType.CATEGORY]: {
        name: 'name',
        description: 'description',
        type: 'hs_product_type',
      },
    };

    const mapping = propertyMap[entityType] || {};
    const result: Record<string, any> = {};

    for (const [internalKey, hubspotKey] of Object.entries(mapping)) {
      if (data[internalKey] !== undefined) {
        result[hubspotKey] = data[internalKey];
      }
    }

    // Pass through any unmapped properties
    for (const [key, value] of Object.entries(data)) {
      if (!mapping[key] && !result[key]) {
        result[key] = value;
      }
    }

    return result;
  }

  private mapHubSpotObjectType(objectType: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'company': EntityType.CUSTOMER,
      'contact': EntityType.CONTACT,
      'deal': EntityType.OPPORTUNITY,
      'product': EntityType.PRODUCT,
    };
    return typeMap[objectType] || EntityType.CUSTOM;
  }

  private mapHubSpotAction(changeType: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'CREATED': 'create',
      'UPDATED': 'update',
      'DELETED': 'delete',
      'MERGED': 'update',
    };
    return actionMap[changeType?.toUpperCase()] || 'update';
  }
}
