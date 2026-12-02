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
export class SapAdapter extends BaseProviderAdapter {
  protected readonly providerName = 'SAP S/4HANA';
  protected readonly baseUrl = 'https://{host}:{port}/sap/opu/odata/sap';

  protected readonly capabilities: ProviderCapabilities = {
    supportedEntities: [
      EntityType.PRODUCT,
      EntityType.CATEGORY,
      EntityType.SUPPLIER,
      EntityType.CUSTOMER,
      EntityType.ORDER,
      EntityType.ORDER_ITEM,
      EntityType.INVOICE,
      EntityType.INVENTORY,
      EntityType.LOCATION,
      EntityType.PRICE_LIST,
      EntityType.TAX_RATE,
      EntityType.PAYMENT,
    ],
    supportedOperations: {
      read: true,
      write: true,
      delete: false,
      webhook: false,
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
    maxBatchSize: 1000,
  };

  constructor(
    httpService: HttpService,
    configService: ConfigService,
  ) {
    super(httpService, configService);
  }

  async authenticate(config: Record<string, any>, credentials: ProviderCredentials): Promise<AuthResult> {
    const { client_id, client_secret, token_url } = credentials;
    if (!client_id || !client_secret || !token_url) {
      throw new Error('SAP OAuth2 credentials (client_id, client_secret, token_url) are required');
    }

    const auth = Buffer.from(`${client_id}:${client_secret}`).toString('base64');
    const response = await firstValueFrom(this.httpService.post(
      token_url,
      new URLSearchParams({ grant_type: 'client_credentials' }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${auth}`,
        },
      }
    ));

    return {
      accessToken: response.data.access_token,
      expiresAt: new Date(Date.now() + (response.data.expires_in || 3600) * 1000),
      tokenType: response.data.token_type || 'Bearer',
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
      $format: 'json',
      $top: Math.min(options.limit || 1000, this.getMaxBatchSize()),
      $skip: parseInt(options.cursor || '0', 10),
      ...this.buildSapFilters(filters, options.since),
    };

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('GET', url, credentials, config, undefined, params);

    const data = response.data?.d?.results || [];
    const nextSkip = parseInt(options.cursor || '0', 10) + data.length;
    const hasMore = data.length === (options.limit || 1000);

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
    const endpoint = this.getEntityEndpoint(entityType);
    const payload = this.buildSapPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('POST', url, credentials, config, payload);

    const created = response.data?.d || response.data;
    return { id: created[this.getIdField(entityType)]?.toString() || '', externalId: created[this.getIdField(entityType)]?.toString() || '', ...created };
  }

  async updateEntity(
    entityType: EntityType,
    externalId: string,
    data: Record<string, any>,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<UpdateEntityResult> {
    const endpoint = `${this.getEntityEndpoint(entityType)}('${externalId}')`;
    const payload = this.buildSapPayload(entityType, data);

    const url = this.buildUrl(endpoint, config);
    const response = await this.makeRequest('PATCH', url, credentials, config, payload, undefined, {
      'If-Match': '*',
    });

    const updated = response.data?.d || response.data;
    return { id: externalId, ...updated };
  }

  async deleteEntity(
    entityType: EntityType,
    externalId: string,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<void> {
    const endpoint = `${this.getEntityEndpoint(entityType)}('${externalId}')`;
    const url = this.buildUrl(endpoint, config);
    await this.makeRequest('DELETE', url, credentials, config, undefined, undefined, {
      'If-Match': '*',
    });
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
    // SAP doesn't have standard webhooks; would need custom implementation
    return null;
  }

  buildWebhookPayload(event: WebhookEvent): any {
    return event.payload;
  }

  private getEntityEndpoint(entityType: EntityType): string {
    const endpoints: Partial<Record<EntityType, string>> = {
      [EntityType.PRODUCT]: 'API_PRODUCT_SRV/Products',
      [EntityType.CATEGORY]: 'API_PRODUCT_CATEGORY_SRV/ProductCategories',
      [EntityType.SUPPLIER]: 'API_BUSINESS_PARTNER_SRV/A_Supplier',
      [EntityType.CUSTOMER]: 'API_BUSINESS_PARTNER_SRV/A_Customer',
      [EntityType.ORDER]: 'API_PURCHASE_ORDER_PROCESS_SRV/A_PurchaseOrder',
      [EntityType.ORDER_ITEM]: 'API_PURCHASE_ORDER_PROCESS_SRV/A_PurchaseOrderItem',
      [EntityType.INVOICE]: 'API_INVOICE_PROCESS_SRV/A_SupplierInvoice',
      [EntityType.INVENTORY]: 'API_MATERIAL_STOCK_SRV/A_MaterialStock',
      [EntityType.LOCATION]: 'API_PLANT_SRV/A_Plant',
      [EntityType.PRICE_LIST]: 'API_PRODUCT_PRICE_SRV/A_ProductPrice',
      [EntityType.TAX_RATE]: 'API_TAX_CODE_SRV/A_TaxCode',
      [EntityType.PAYMENT]: 'API_PAYMENT_SRV/A_Payment',
      [EntityType.SHIPMENT]: 'API_DELIVERY_SRV/A_Delivery',
      [EntityType.CONTACT]: 'API_BUSINESS_PARTNER_SRV/A_BusinessPartnerContact',
      [EntityType.LEAD]: 'API_LEAD_SRV/A_Lead',
      [EntityType.OPPORTUNITY]: 'API_OPPORTUNITY_SRV/A_Opportunity',
      [EntityType.SUBSCRIPTION]: 'API_SUBSCRIPTION_SRV/A_Subscription',
      [EntityType.CUSTOM]: 'CUSTOM',
    };

    return endpoints[entityType] || 'CUSTOM';
  }

  private getIdField(entityType: EntityType): string {
    const idFields: Partial<Record<EntityType, string>> = {
      [EntityType.PRODUCT]: 'Product',
      [EntityType.CATEGORY]: 'ProductCategory',
      [EntityType.SUPPLIER]: 'Supplier',
      [EntityType.CUSTOMER]: 'Customer',
      [EntityType.ORDER]: 'PurchaseOrder',
      [EntityType.ORDER_ITEM]: 'PurchaseOrderItem',
      [EntityType.INVOICE]: 'SupplierInvoice',
      [EntityType.INVENTORY]: 'Material',
      [EntityType.LOCATION]: 'Plant',
      [EntityType.PRICE_LIST]: 'PriceList',
      [EntityType.TAX_RATE]: 'TaxCode',
      [EntityType.PAYMENT]: 'Payment',
      [EntityType.SHIPMENT]: 'Delivery',
      [EntityType.CONTACT]: 'BusinessPartnerContact',
      [EntityType.LEAD]: 'Lead',
      [EntityType.OPPORTUNITY]: 'Opportunity',
      [EntityType.SUBSCRIPTION]: 'Subscription',
      [EntityType.CUSTOM]: 'ID',
    };

    return idFields[entityType] || 'ID';
  }

  private buildSapFilters(filters: Record<string, any>, since?: Date): Record<string, any> {
    const filterParts: string[] = [];

    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null) {
        if (typeof value === 'string') {
          filterParts.push(`${key} eq '${value}'`);
        } else {
          filterParts.push(`${key} eq ${value}`);
        }
      }
    }

    if (since) {
      filterParts.push(`LastChangeDateTime ge datetime'${since.toISOString()}'`);
    }

    return filterParts.length > 0 ? { $filter: filterParts.join(' and ') } : {};
  }

  private buildSapPayload(entityType: EntityType, data: Record<string, any>): any {
    // Convert camelCase to SAP field names (PascalCase)
    const payload: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      const sapKey = key.charAt(0).toUpperCase() + key.slice(1);
      payload[sapKey] = value;
    }
    return payload;
  }
}
