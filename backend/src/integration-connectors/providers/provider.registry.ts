import { Injectable, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';

import {
  EntityType,
  ProviderCapabilities,
  ProviderCredentials,
  RateLimitConfig,
} from '../entities';
import { BaseProviderAdapter } from './base.adapter';
import { CustomAdapter, CustomAdapterConfig } from './custom.adapter';
import { ShopifyAdapter } from './shopify.adapter';
import { SapAdapter } from './sap.adapter';
import { NetSuiteAdapter } from './netsuite.adapter';
import { SalesforceAdapter } from './salesforce.adapter';
import { HubSpotAdapter } from './hubspot.adapter';
import { QuickBooksAdapter } from './quickbooks.adapter';
import { ShiprocketAdapter } from './shiprocket.adapter';
import { RazorpayAdapter } from './razorpay.adapter';
import { StripeAdapter } from './stripe.adapter';

export type ProviderAdapterInstance = BaseProviderAdapter & {
  getCapabilities(): ProviderCapabilities;
};

@Injectable()
export class ProviderRegistry implements OnModuleInit {
  private adapters = new Map<IntegrationProvider, ProviderAdapterInstance>();
  private customAdapter: CustomAdapter;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly shopifyAdapter: ShopifyAdapter,
    private readonly sapAdapter: SapAdapter,
    private readonly netsuiteAdapter: NetSuiteAdapter,
    private readonly salesforceAdapter: SalesforceAdapter,
    private readonly hubspotAdapter: HubSpotAdapter,
    private readonly quickbooksAdapter: QuickBooksAdapter,
    private readonly shiprocketAdapter: ShiprocketAdapter,
    private readonly razorpayAdapter: RazorpayAdapter,
    private readonly stripeAdapter: StripeAdapter,
    private readonly customAdapterInstance: CustomAdapter,
  ) {
    this.customAdapter = customAdapterInstance;
  }

  onModuleInit(): void {
    this.registerBuiltInAdapters();
  }

  private registerBuiltInAdapters(): void {
    this.adapters.set(IntegrationProvider.SHOPIFY, this.shopifyAdapter);
    this.adapters.set(IntegrationProvider.SAP, this.sapAdapter);
    this.adapters.set(IntegrationProvider.NETSUITE, this.netsuiteAdapter);
    this.adapters.set(IntegrationProvider.SALESFORCE, this.salesforceAdapter);
    this.adapters.set(IntegrationProvider.HUBSPOT, this.hubspotAdapter);
    this.adapters.set(IntegrationProvider.QUICKBOOKS, this.quickbooksAdapter);
    this.adapters.set(IntegrationProvider.SHIPROCKET, this.shiprocketAdapter);
    this.adapters.set(IntegrationProvider.RAZORPAY, this.razorpayAdapter);
    this.adapters.set(IntegrationProvider.STRIPE, this.stripeAdapter);
    this.adapters.set(IntegrationProvider.CUSTOM, this.customAdapter);
  }

  getAdapter(provider: IntegrationProvider): ProviderAdapterInstance | undefined {
    return this.adapters.get(provider);
  }

  getAdapterOrThrow(provider: IntegrationProvider): ProviderAdapterInstance {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new Error(`No adapter registered for provider: ${provider}`);
    }
    return adapter;
  }

  registerCustomAdapter(config: CustomAdapterConfig): void {
    this.customAdapter.configure(config);
  }

  getAllProviders(): IntegrationProvider[] {
    return Array.from(this.adapters.keys());
  }

  getProviderCapabilities(provider: IntegrationProvider): ProviderCapabilities | undefined {
    const adapter = this.adapters.get(provider);
    return adapter?.getCapabilities();
  }

  getSupportedEntities(provider: IntegrationProvider): EntityType[] {
    const adapter = this.adapters.get(provider);
    return adapter?.getSupportedEntities() || [];
  }

  isEntitySupported(provider: IntegrationProvider, entityType: EntityType): boolean {
    const adapter = this.adapters.get(provider);
    if (!adapter) return false;
    return adapter.getSupportedEntities().includes(entityType);
  }

  getProviderRateLimits(provider: IntegrationProvider): RateLimitConfig | undefined {
    const adapter = this.adapters.get(provider);
    return adapter?.getRateLimits();
  }

  getProviderAuthType(provider: IntegrationProvider): 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom' | undefined {
    const adapter = this.adapters.get(provider);
    return adapter?.getAuthType();
  }

  async testProviderConnection(
    provider: IntegrationProvider,
    config: Record<string, any>,
    credentials: ProviderCredentials
  ): Promise<{ success: boolean; message: string }> {
    try {
      const adapter = this.getAdapterOrThrow(provider);
      const success = await adapter.testConnection(config, credentials);
      return { success, message: success ? 'Connection successful' : 'Connection failed' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  getProviderMetadata(provider: IntegrationProvider): {
    name: string;
    capabilities: ProviderCapabilities;
    authType: string;
    supportedEntities: EntityType[];
  } | null {
    const adapter = this.adapters.get(provider);
    if (!adapter) return null;

    return {
      name: (adapter as any).providerName || provider,
      capabilities: adapter.getCapabilities(),
      authType: adapter.getAuthType() || 'unknown',
      supportedEntities: adapter.getSupportedEntities(),
    };
  }
}

// Provider enum for reference
export enum IntegrationProvider {
  SHOPIFY = 'shopify',
  SAP = 'sap',
  ORACLE = 'oracle',
  NETSUITE = 'netsuite',
  MICROSOFT_DYNAMICS = 'microsoft_dynamics',
  SALESFORCE = 'salesforce',
  HUBSPOT = 'hubspot',
  ZOHO = 'zoho',
  PIPEDRIVE = 'pipedrive',
  QUICKBOOKS = 'quickbooks',
  XERO = 'xero',
  SAGE = 'sage',
  SHIPROCKET = 'shiprocket',
  DELHIVERY = 'delhivery',
  BLUEDART = 'bluedart',
  FEDEX = 'fedex',
  DHL = 'dhl',
  RAZORPAY = 'razorpay',
  STRIPE = 'stripe',
  PAYTM = 'paytm',
  PHONEPE = 'phonepe',
  CASH_FREE = 'cashfree',
  GSTN = 'gstn',
  CLEARTAX = 'cleartax',
  AVALARA = 'avalara',
  CIN7 = 'cin7',
  DEAR = 'dear',
  TRADEGECKO = 'tradegecko',
  CUSTOM = 'custom',
}