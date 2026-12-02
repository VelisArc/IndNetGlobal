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
export class SalesforceAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'Salesforce';
  protected readonly baseUrl = 'https://{instance}.salesforce.com/services/data/v{version}';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.CUSTOMER,
      EntityType.CONTACT,
      EntityType.LEAD,
      EntityType.OPPORTUNITY,
      EntityType.ORDER,
      EntityType.ORDER_ITEM,
      EntityType.INVOICE,
      EntityType.PAYMENT,
      EntityType.PRODUCT,
      EntityType.PRICE_LIST,
      EntityType.SUBSCRIPTION,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: true,
      webhook: true,
      bulk: true,
    },
    rateLimits: {
      requestsPerSecond: 25,
      requestsPerMinute: 1000,
      requestsPerHour: 100000,
      burstAllowance: 50,
    },
    authType: 'oauth2',
    paginationType: 'cursor',
    maxBatchSize: 2000,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { client_id, client_secret, refresh_token, instance_url } = credentials;
    if (!client_id || !client_secret || !refresh_token || !instance_url) {
      throw new Error('Salesforce OAuth2 credentials (client_id, client_secret, refresh_token, instance_url) are required');
    }

    const response = await firstValueFrom(this.httpService.post(
      `${instance_url}/services/oauth2/token`,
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
      expiresAt: new Date(Date.now() + (response.data.expires_in || 7200) * 1000),
      tokenType: response.data.token_type || 'Bearer',
      refreshToken: refresh_token,
    };
  }

  async fetchEntities(
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>,
    options: { cursor?: string; limit?: number; since?: Date }
  ): Promise<PaginatedResult<any>> {
    const objectName = this.getSObjectName(entityType);
    const fields = this.getDefaultFields(entityType);
    const query = this.buildSOQLQuery(objectName, fields, filters, options.since);

    const url = this.buildUrl('query', config);
    const params: Record<string, any> = { q: query };

    if (options.cursor) {
      params.q = options.cursor; // Salesforce returns nextRecordsUrl for pagination
    }

    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.records || [];
    const nextCursor = response.data?.nextRecordsUrl ? response.data.nextRecordsUrl.replace('/services/data/v[0-9.]+/query/', '') : undefined;
    const hasMore = !response.data?.done;

    return {
      data,
      nextCursor,
      hasMore,
    };
  }

  async createEntity(
    entityType: EntityType,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<CreateEntityResult> {
    const objectName = this.getSObjectName(entityType);
    const payload = this.buildSalesforcePayload(entityType, data);

    const url = this.buildUrl(`sobjects/${objectName}`, config);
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
    const objectName = this.getSObjectName(entityType);
    const payload = this.buildSalesforcePayload(entityType, data);

    const url = this.buildUrl(`sobjects/${objectName}/${externalId}`, config);
    const response = await this.makeRequest('PATCH', url, credentials, config, payload);

    return { id: externalId, ...response.data };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    const objectName = this.getSObjectName(entityType);
    const url = this.buildUrl(`sobjects/${objectName}/${externalId}`, config);
    await this.makeRequest('DELETE', url, credentials, config);
  }

  async testConnection(config: Record<string, any>, credentials: ProviderCredentials): Promise<boolean> {
    try {
      const auth = await this.authenticate(config, credentials);
      const url = this.buildUrl('limits', { ...config, base_url: credentials.instance_url });
      await this.makeRequest('GET', url, credentials, config, undefined, undefined, {
        Authorization: `Bearer ${auth.accessToken}`,
      });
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
    // Salesforce uses HMAC-SHA256 for webhook signatures
    const signature = headers['x-salesforce-signature'] || headers['X-Salesforce-Signature'];
    if (!signature || !secret) return null;

    const crypto = require('crypto');
    const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    if (expected !== signature) {
      throw new Error('Invalid Salesforce webhook signature');
    }

    return {
      eventType: payload.event?.type || 'unknown',
      entityType: this.mapSObjectType(payload.event?.objectType),
      entityId: payload.event?.recordId || '',
      action: this.mapSalesforceAction(payload.event?.changeType),
      timestamp: new Date(payload.event?.replayId ? Date.now() : Date.now()),
      payload,
    };
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return {
      event: {
        type: event.eventType,
        objectType: event.entityType,
        recordId: event.entityId,
        changeType: event.action,
        replayId: Date.now().toString(),
      },
      payload: event.payload,
    };
  }

  private getSObjectName(entityType: EntityType): string {
    const objectMap: Partial<Record<EntityType, string>> = {
      [EntityType.CUSTOMER]: 'Account',
      [EntityType.CONTACT]: 'Contact',
      [EntityType.LEAD]: 'Lead',
      [EntityType.OPPORTUNITY]: 'Opportunity',
      [EntityType.ORDER]: 'Order',
      [EntityType.ORDER_ITEM]: 'OrderItem',
      [EntityType.INVOICE]: 'Invoice',
      [EntityType.PAYMENT]: 'Payment',
      [EntityType.PRODUCT]: 'Product2',
      [EntityType.PRICE_LIST]: 'PricebookEntry',
      [EntityType.SUBSCRIPTION]: 'Subscription',
      [EntityType.CATEGORY]: 'ProductCategory',
      [EntityType.SUPPLIER]: 'Account',
      [EntityType.INVENTORY]: 'Product2',
      [EntityType.LOCATION]: 'Location',
      [EntityType.TAX_RATE]: 'TaxRate',
      [EntityType.SHIPMENT]: 'Shipment',
      [EntityType.CUSTOM]: 'CustomObject__c',
    };

    return objectMap[entityType] || 'CustomObject__c';
  }

  private getDefaultFields(entityType: EntityType): string[] {
    const fieldsMap: Partial<Record<EntityType, string[]>> = {
      [EntityType.CUSTOMER]: ['Id', 'Name', 'Email', 'Phone', 'BillingAddress', 'ShippingAddress', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.CONTACT]: ['Id', 'FirstName', 'LastName', 'Email', 'Phone', 'AccountId', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.LEAD]: ['Id', 'FirstName', 'LastName', 'Email', 'Phone', 'Company', 'Status', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.OPPORTUNITY]: ['Id', 'Name', 'AccountId', 'Amount', 'StageName', 'CloseDate', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.ORDER]: ['Id', 'OrderNumber', 'AccountId', 'Status', 'EffectiveDate', 'TotalAmount', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.ORDER_ITEM]: ['Id', 'OrderId', 'Product2Id', 'Quantity', 'UnitPrice', 'TotalPrice', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.INVOICE]: ['Id', 'Name', 'AccountId', 'Status', 'InvoiceDate', 'TotalAmount', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.PAYMENT]: ['Id', 'AccountId', 'Amount', 'PaymentDate', 'Status', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.PRODUCT]: ['Id', 'Name', 'ProductCode', 'Description', 'Family', 'IsActive', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.PRICE_LIST]: ['Id', 'Product2Id', 'Pricebook2Id', 'UnitPrice', 'IsActive', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.SUBSCRIPTION]: ['Id', 'Name', 'AccountId', 'Status', 'StartDate', 'EndDate', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.CATEGORY]: ['Id', 'Name', 'Description', 'ParentCategoryId', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.SUPPLIER]: ['Id', 'Name', 'Email', 'Phone', 'BillingAddress', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.INVENTORY]: ['Id', 'Name', 'ProductCode', 'QuantityOnHand', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.LOCATION]: ['Id', 'Name', 'Address', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.TAX_RATE]: ['Id', 'Name', 'Rate', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.SHIPMENT]: ['Id', 'OrderId', 'TrackingNumber', 'Status', 'ShippedDate', 'CreatedDate', 'LastModifiedDate'],
      [EntityType.CUSTOM]: ['Id', 'Name', 'CreatedDate', 'LastModifiedDate'],
    };

    return fieldsMap[entityType] || ['Id', 'Name', 'CreatedDate', 'LastModifiedDate'];
  }

  private buildSOQLQuery(objectName: string, fields: string[], filters: Record<string, any>, since?: Date): string {
    const fieldList = fields.join(', ');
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
      whereClauses.push(`LastModifiedDate >= ${since.toISOString().replace('T', ' ').replace('Z', '')}`);
    }

    const whereClause = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(' AND ')}` : '';
    return `SELECT ${fieldList} FROM ${objectName}${whereClause} ORDER BY LastModifiedDate DESC LIMIT 2000`;
  }

  private buildSalesforcePayload(entityType: EntityType, data: Record<string, any>): any {
    // Convert to Salesforce field format
    const payload: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      // Salesforce fields are typically PascalCase
      const sfKey = key.charAt(0).toUpperCase() + key.slice(1);
      payload[sfKey] = value;
    }
    return payload;
  }

  private mapSObjectType(objectType: string): EntityType {
    const typeMap: Record<string, EntityType> = {
      'Account': EntityType.CUSTOMER,
      'Contact': EntityType.CONTACT,
      'Lead': EntityType.LEAD,
      'Opportunity': EntityType.OPPORTUNITY,
      'Order': EntityType.ORDER,
      'OrderItem': EntityType.ORDER_ITEM,
      'Invoice': EntityType.INVOICE,
      'Payment': EntityType.PAYMENT,
      'Product2': EntityType.PRODUCT,
      'PricebookEntry': EntityType.PRICE_LIST,
      'Subscription': EntityType.SUBSCRIPTION,
    };

    return typeMap[objectType] || EntityType.CUSTOM;
  }

  private mapSalesforceAction(changeType: string): 'create' | 'update' | 'delete' {
    const actionMap: Record<string, 'create' | 'update' | 'delete'> = {
      'CREATE': 'create',
      'UPDATE': 'update',
      'DELETE': 'delete',
      'UNDELETE': 'update',
    };
    return actionMap[changeType?.toUpperCase()] || 'update';
  }
}
