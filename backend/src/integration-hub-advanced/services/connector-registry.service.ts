import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Connector } from '../entities/connector.entity';
import { MarketplaceListing } from '../entities/marketplace-listing.entity';
import { ConnectorReview } from '../entities/connector-review.entity';
import { IntegrationTemplate } from '../entities/integration-template.entity';

interface ConnectorManifest {
  connectorId: string;
  name: string;
  version: string;
  category: string;
  subCategory: string;
  description: string;
  authConfig: any;
  configSchema: any;
  uiSchema?: any;
  capabilities: any;
  supportedOperations?: any;
  webhookEvents?: any;
  rateLimits?: any;
  documentationUrl?: string;
  logoUrl?: string;
  pricing?: any;
  tags?: string[];
}

@Injectable()
export class ConnectorRegistryService implements OnModuleInit {
  private readonly logger = new Logger(ConnectorRegistryService.name);
  private readonly builtInConnectors: Map<string, ConnectorManifest> = new Map();

  constructor(
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    @InjectRepository(MarketplaceListing)
    private readonly listingRepo: Repository<MarketplaceListing>,
    @InjectRepository(ConnectorReview)
    private readonly reviewRepo: Repository<ConnectorReview>,
    @InjectRepository(IntegrationTemplate)
    private readonly templateRepo: Repository<IntegrationTemplate>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    try {
      await this.registerBuiltInConnectors();
      this.logger.log('Connector Registry initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async registerBuiltInConnectors(): Promise<void> {
    const connectors: ConnectorManifest[] = [
      // ERP & Accounting
      this.createConnector('netsuite', 'NetSuite', 'erp', 'accounting', {
        authType: 'oauth2',
        scopes: ['restlets', 'rest_web_services'],
      }),
      this.createConnector('sap-business-one', 'SAP Business One', 'erp', 'accounting', {
        authType: 'basic',
        serviceLayer: true,
      }),
      this.createConnector('microsoft-dynamics-365', 'Microsoft Dynamics 365', 'erp', 'accounting', {
        authType: 'oauth2',
        dataverse: true,
      }),
      this.createConnector('oracle-netsuite', 'Oracle NetSuite', 'erp', 'accounting', {
        authType: 'token',
        restlets: true,
      }),
      this.createConnector('quickbooks-online', 'QuickBooks Online', 'erp', 'accounting', {
        authType: 'oauth2',
        companyId: true,
      }),
      this.createConnector('xero', 'Xero', 'erp', 'accounting', {
        authType: 'oauth2',
        tenantId: true,
      }),
      this.createConnector('sage-intacct', 'Sage Intacct', 'erp', 'accounting', {
        authType: 'api_key',
        senderId: true,
      }),

      // CRM
      this.createConnector('salesforce', 'Salesforce', 'crm', 'sales', {
        authType: 'oauth2',
        apiVersion: 'v58',
        bulkApi: true,
      }),
      this.createConnector('hubspot', 'HubSpot', 'crm', 'marketing', {
        authType: 'oauth2',
        scopes: ['contacts', 'deals', 'companies'],
      }),
      this.createConnector('pipedrive', 'Pipedrive', 'crm', 'sales', {
        authType: 'api_key',
        domain: true,
      }),
      this.createConnector('zoho-crm', 'Zoho CRM', 'crm', 'sales', {
        authType: 'oauth2',
        modules: ['Leads', 'Contacts', 'Accounts', 'Deals'],
      }),
      this.createConnector('freshworks', 'Freshworks CRM', 'crm', 'sales', {
        authType: 'api_key',
        domain: true,
      }),
      this.createConnector('monday-crm', 'Monday.com CRM', 'crm', 'sales', {
        authType: 'api_key',
        boardId: true,
      }),

      // E-Commerce
      this.createConnector('shopify', 'Shopify', 'ecommerce', 'platform', {
        authType: 'oauth2',
        scopes: ['read_products', 'read_orders', 'read_customers'],
        webhooks: true,
      }),
      this.createConnector('woocommerce', 'WooCommerce', 'ecommerce', 'platform', {
        authType: 'api_key',
        consumerKey: true,
        consumerSecret: true,
      }),
      this.createConnector('magento', 'Magento 2', 'ecommerce', 'platform', {
        authType: 'oauth1',
        integration: true,
      }),
      this.createConnector('bigcommerce', 'BigCommerce', 'ecommerce', 'platform', {
        authType: 'oauth2',
        storeHash: true,
      }),
      this.createConnector('amazon-sp-api', 'Amazon SP-API', 'ecommerce', 'marketplace', {
        authType: 'oauth2',
        roles: ['Vendor', 'Seller'],
      }),
      this.createConnector('ebay', 'eBay', 'ecommerce', 'marketplace', {
        authType: 'oauth2',
        environment: 'production',
      }),

      // Marketing & Automation
      this.createConnector('mailchimp', 'Mailchimp', 'marketing', 'email', {
        authType: 'oauth2',
        serverPrefix: true,
      }),
      this.createConnector('klaviyo', 'Klaviyo', 'marketing', 'email', {
        authType: 'api_key',
        revision: '2023-01-24',
      }),
      this.createConnector('braze', 'Braze', 'marketing', 'engagement', {
        authType: 'api_key',
        restEndpoint: true,
      }),
      this.createConnector('iterable', 'Iterable', 'marketing', 'engagement', {
        authType: 'api_key',
        apiVersion: 'v2',
      }),
      this.createConnector('activecampaign', 'ActiveCampaign', 'marketing', 'automation', {
        authType: 'api_key',
        url: true,
      }),
      this.createConnector('marketo', 'Marketo', 'marketing', 'automation', {
        authType: 'oauth2',
        identity: true,
      }),

      // Communication
      this.createConnector('slack', 'Slack', 'communication', 'messaging', {
        authType: 'oauth2',
        scopes: ['channels:read', 'chat:write', 'users:read'],
        botToken: true,
      }),
      this.createConnector('microsoft-teams', 'Microsoft Teams', 'communication', 'messaging', {
        authType: 'oauth2',
        graphApi: true,
      }),
      this.createConnector('twilio', 'Twilio', 'communication', 'sms', {
        authType: 'basic',
        accountSid: true,
        authToken: true,
      }),
      this.createConnector('sendgrid', 'SendGrid', 'communication', 'email', {
        authType: 'api_key',
        apiVersion: 'v3',
      }),
      this.createConnector('whatsapp-business', 'WhatsApp Business', 'communication', 'messaging', {
        authType: 'oauth2',
        phoneNumberId: true,
      }),

      // Payment & Finance
      this.createConnector('stripe', 'Stripe', 'payment', 'processing', {
        authType: 'api_key',
        apiVersion: '2023-10-16',
        webhooks: true,
      }),
      this.createConnector('paypal', 'PayPal', 'payment', 'processing', {
        authType: 'oauth2',
        environment: 'live',
      }),
      this.createConnector('square', 'Square', 'payment', 'pos', {
        authType: 'oauth2',
        locationId: true,
      }),
      this.createConnector('razorpay', 'Razorpay', 'payment', 'processing', {
        authType: 'basic',
        keyId: true,
        keySecret: true,
      }),
      this.createConnector('adyen', 'Adyen', 'payment', 'processing', {
        authType: 'api_key',
        merchantAccount: true,
      }),
      this.createConnector('plaid', 'Plaid', 'finance', 'banking', {
        authType: 'oauth2',
        products: ['transactions', 'auth', 'identity'],
      }),

      // Supply Chain & Logistics
      this.createConnector('shipstation', 'ShipStation', 'logistics', 'shipping', {
        authType: 'basic',
        apiKey: true,
        apiSecret: true,
      }),
      this.createConnector('easypost', 'EasyPost', 'logistics', 'shipping', {
        authType: 'api_key',
        testMode: true,
      }),
      this.createConnector('shippo', 'Shippo', 'logistics', 'shipping', {
        authType: 'api_key',
        testMode: true,
      }),
      this.createConnector('fedex', 'FedEx', 'logistics', 'carrier', {
        authType: 'oauth2',
        accountNumber: true,
      }),
      this.createConnector('ups', 'UPS', 'logistics', 'carrier', {
        authType: 'oauth2',
        accountNumber: true,
      }),
      this.createConnector('dhl', 'DHL', 'logistics', 'carrier', {
        authType: 'api_key',
        environment: 'production',
      }),

      // Warehouse & Inventory
      this.createConnector('fishbowl', 'Fishbowl Inventory', 'warehouse', 'inventory', {
        authType: 'basic',
        host: true,
        port: true,
      }),
      this.createConnector('dearsystems', 'DEAR Systems', 'warehouse', 'inventory', {
        authType: 'api_key',
        accountId: true,
      }),
      this.createConnector('cin7', 'Cin7', 'warehouse', 'inventory', {
        authType: 'oauth2',
        accountId: true,
      }),

      // HR & Payroll
      this.createConnector('bamboohr', 'BambooHR', 'hr', 'hris', {
        authType: 'api_key',
        subdomain: true,
      }),
      this.createConnector('workday', 'Workday', 'hr', 'hris', {
        authType: 'oauth2',
        tenant: true,
      }),
      this.createConnector('gusto', 'Gusto', 'hr', 'payroll', {
        authType: 'oauth2',
        companyId: true,
      }),
      this.createConnector('adp', 'ADP', 'hr', 'payroll', {
        authType: 'oauth2',
        clientId: true,
      }),

      // Analytics & BI
      this.createConnector('google-analytics', 'Google Analytics 4', 'analytics', 'web', {
        authType: 'oauth2',
        propertyId: true,
      }),
      this.createConnector('mixpanel', 'Mixpanel', 'analytics', 'product', {
        authType: 'api_key',
        projectId: true,
      }),
      this.createConnector('amplitude', 'Amplitude', 'analytics', 'product', {
        authType: 'api_key',
        apiVersion: 'v2',
      }),
      this.createConnector('tableau', 'Tableau', 'analytics', 'bi', {
        authType: 'personal_access_token',
        siteId: true,
      }),
      this.createConnector('power-bi', 'Power BI', 'analytics', 'bi', {
        authType: 'oauth2',
        workspaceId: true,
      }),
      this.createConnector('looker', 'Looker', 'analytics', 'bi', {
        authType: 'api_key',
        baseUrl: true,
      }),

      // Database & Storage
      this.createConnector('postgresql', 'PostgreSQL', 'database', 'sql', {
        authType: 'connection_string',
        ssl: true,
      }),
      this.createConnector('mysql', 'MySQL', 'database', 'sql', {
        authType: 'connection_string',
        ssl: true,
      }),
      this.createConnector('mongodb', 'MongoDB', 'database', 'nosql', {
        authType: 'connection_string',
        database: true,
      }),
      this.createConnector('snowflake', 'Snowflake', 'database', 'warehouse', {
        authType: 'oauth2',
        account: true,
        warehouse: true,
      }),
      this.createConnector('bigquery', 'BigQuery', 'database', 'warehouse', {
        authType: 'oauth2',
        projectId: true,
      }),
      this.createConnector('redshift', 'Amazon Redshift', 'database', 'warehouse', {
        authType: 'iam',
        clusterId: true,
      }),
      this.createConnector('s3', 'Amazon S3', 'storage', 'object', {
        authType: 'aws_credentials',
        region: true,
        bucket: true,
      }),
      this.createConnector('azure-blob', 'Azure Blob Storage', 'storage', 'object', {
        authType: 'connection_string',
        container: true,
      }),
      this.createConnector('gcs', 'Google Cloud Storage', 'storage', 'object', {
        authType: 'service_account',
        projectId: true,
        bucket: true,
      }),

      // Developer Tools
      this.createConnector('github', 'GitHub', 'developer', 'version_control', {
        authType: 'oauth2',
        scopes: ['repo', 'workflow', 'read:org'],
      }),
      this.createConnector('gitlab', 'GitLab', 'developer', 'version_control', {
        authType: 'oauth2',
        scopes: ['api', 'read_repository'],
      }),
      this.createConnector('jira', 'Jira', 'developer', 'project_management', {
        authType: 'basic',
        baseUrl: true,
        email: true,
        apiToken: true,
      }),
      this.createConnector('asana', 'Asana', 'developer', 'project_management', {
        authType: 'oauth2',
        workspaceId: true,
      }),
      this.createConnector('linear', 'Linear', 'developer', 'project_management', {
        authType: 'api_key',
        teamId: true,
      }),

      // AI & ML
      this.createConnector('openai', 'OpenAI', 'ai', 'llm', {
        authType: 'api_key',
        organization: true,
      }),
      this.createConnector('anthropic', 'Anthropic', 'ai', 'llm', {
        authType: 'api_key',
        version: '2023-06-01',
      }),
      this.createConnector('huggingface', 'Hugging Face', 'ai', 'ml_platform', {
        authType: 'api_key',
        modelId: true,
      }),
      this.createConnector('azure-openai', 'Azure OpenAI', 'ai', 'llm', {
        authType: 'api_key',
        endpoint: true,
        deployment: true,
      }),
    ];

    for (const manifest of connectors) {
      this.builtInConnectors.set(manifest.connectorId, manifest);
      await this.upsertConnector(manifest);
    }

    this.logger.log(`Registered ${connectors.length} built-in connectors`);
  }

  private createConnector(
    id: string,
    name: string,
    category: string,
    subCategory: string,
    config: any,
  ): ConnectorManifest {
    return {
      connectorId: id,
      name,
      version: '1.0.0',
      category,
      subCategory,
      description: `${name} connector for ${category} integration`,
      authConfig: this.getAuthConfig(config.authType),
      configSchema: this.getConfigSchema(config),
      capabilities: this.getCapabilities(category),
      rateLimits: { requestsPerMinute: 60, burstLimit: 10 },
      tags: [category, subCategory, config.authType],
      ...config,
    };
  }

  private getAuthConfig(authType: string): any {
    const configs: Record<string, any> = {
      oauth2: { type: 'oauth2', fields: ['clientId', 'clientSecret', 'redirectUri', 'scopes'] },
      api_key: { type: 'api_key', fields: ['apiKey'] },
      basic: { type: 'basic', fields: ['username', 'password'] },
      connection_string: { type: 'connection_string', fields: ['connectionString'] },
      token: { type: 'token', fields: ['accessToken', 'refreshToken'] },
      aws_credentials: { type: 'aws_credentials', fields: ['accessKeyId', 'secretAccessKey', 'region'] },
      service_account: { type: 'service_account', fields: ['projectId', 'privateKey', 'clientEmail'] },
      personal_access_token: { type: 'personal_access_token', fields: ['token'] },
      iam: { type: 'iam', fields: ['roleArn', 'externalId'] },
    };
    return configs[authType] || { type: 'custom', fields: [] };
  }

  private getConfigSchema(config: any): any {
    return {
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(config).map(([key, value]) => [key, { type: typeof value }])
      ),
      required: Object.keys(config).filter(k => typeof config[k] !== 'object'),
    };
  }

  private getCapabilities(category: string): any {
    const baseCapabilities = {
      sync: true,
      webhooks: false,
      realtime: false,
      batch: true,
      incremental: true,
      fullRefresh: true,
    };

    const categoryCapabilities: Record<string, any> = {
      ecommerce: { ...baseCapabilities, webhooks: true, realtime: true },
      communication: { ...baseCapabilities, webhooks: true, realtime: true },
      payment: { ...baseCapabilities, webhooks: true },
      marketing: { ...baseCapabilities, webhooks: true, realtime: true },
      logistics: { ...baseCapabilities, webhooks: true },
      crm: { ...baseCapabilities, webhooks: true, realtime: true },
      erp: { ...baseCapabilities, batch: true },
      analytics: { ...baseCapabilities, batch: true },
      database: { ...baseCapabilities, realtime: true },
      storage: { ...baseCapabilities, realtime: true },
      ai: { ...baseCapabilities, realtime: true },
    };

    return categoryCapabilities[category] || baseCapabilities;
  }

  private async upsertConnector(manifest: ConnectorManifest): Promise<Connector> {
    let connector = await this.connectorRepo.findOne({ where: { connectorId: manifest.connectorId } });

    if (!connector) {
      connector = this.connectorRepo.create({ connectorId: manifest.connectorId });
    }

    Object.assign(connector, {
      name: manifest.name,
      slug: manifest.connectorId,
      description: manifest.description,
      category: manifest.category,
      subCategory: manifest.subCategory,
      version: manifest.version,
      publisherId: 'indnetglobal',
      publisherName: 'IndNetGlobal',
      authConfig: manifest.authConfig,
      configSchema: manifest.configSchema,
      capabilities: manifest.capabilities,
      supportedOperations: manifest.supportedOperations,
      webhookEvents: manifest.webhookEvents,
      rateLimits: manifest.rateLimits,
      documentationUrl: manifest.documentationUrl,
      logoUrl: manifest.logoUrl,
      pricing: manifest.pricing,
      tags: manifest.tags,
      isActive: true,
      isCertified: true,
    });

    return this.connectorRepo.save(connector);
  }

  async getConnector(connectorId: string): Promise<Connector | null> {
    return this.connectorRepo.findOne({ where: { connectorId, isActive: true } });
  }

  async getConnectors(filters: { category?: string; subCategory?: string; search?: string; tags?: string[] } = {}): Promise<Connector[]> {
    const query = this.connectorRepo.createQueryBuilder('c')
      .where('c.isActive = :isActive', { isActive: true });

    if (filters.category) {
      query.andWhere('c.category = :category', { category: filters.category });
    }

    if (filters.subCategory) {
      query.andWhere('c.subCategory = :subCategory', { subCategory: filters.subCategory });
    }

    if (filters.search) {
      query.andWhere('(c.name ILIKE :search OR c.description ILIKE :search)', { search: `%${filters.search}%` });
    }

    if (filters.tags?.length) {
      query.andWhere('c.tags && :tags', { tags: filters.tags });
    }

    return query.orderBy('c.installCount', 'DESC').addOrderBy('c.rating', 'DESC').getMany();
  }

  async getCategories(): Promise<string[]> {
    const result = await this.connectorRepo
      .createQueryBuilder('c')
      .select('DISTINCT c.category', 'category')
      .where('c.isActive = true')
      .getRawMany();
    return result.map(r => r.category);
  }

  async getSubCategories(category: string): Promise<string[]> {
    const result = await this.connectorRepo
      .createQueryBuilder('c')
      .select('DISTINCT c.subCategory', 'subCategory')
      .where('c.isActive = true AND c.category = :category', { category })
      .getRawMany();
    return result.map(r => r.subCategory);
  }

  async createMarketplaceListing(listing: Partial<MarketplaceListing>): Promise<MarketplaceListing> {
    const entity = this.listingRepo.create(listing);
    return this.listingRepo.save(entity);
  }

  async getMarketplaceListings(filters: { category?: string; status?: string; publisherId?: string } = {}): Promise<MarketplaceListing[]> {
    const query = this.listingRepo.createQueryBuilder('l')
      .where('l.status = :status', { status: filters.status || 'published' });

    if (filters.category) query.andWhere('l.category = :category', { category: filters.category });
    if (filters.publisherId) query.andWhere('l.publisherId = :publisherId', { publisherId: filters.publisherId });

    return query.orderBy('l.rating', 'DESC').addOrderBy('l.installCount', 'DESC').getMany();
  }

  async createReview(review: Partial<ConnectorReview>): Promise<ConnectorReview> {
    const entity = this.reviewRepo.create(review);
    const saved = await this.reviewRepo.save(entity);

    await this.updateConnectorRating(review.connectorId!);

    return saved;
  }

  async getReviews(connectorId: string, limit: number = 50): Promise<ConnectorReview[]> {
    return this.reviewRepo.find({
      where: { connectorId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  private async updateConnectorRating(connectorId: string): Promise<void> {
    const reviews = await this.reviewRepo.find({ where: { connectorId } });
    if (reviews.length === 0) return;

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.connectorRepo.update(connectorId, {
      rating: Math.round(avgRating * 10) / 10,
      reviewCount: reviews.length,
    });
  }

  async getIntegrationTemplates(filters: { category?: string } = {}): Promise<IntegrationTemplate[]> {
    const query = this.templateRepo.createQueryBuilder('t')
      .where('t.isActive = true');

    if (filters.category) {
      query.andWhere('t.category = :category', { category: filters.category });
    }

    return query.orderBy('t.usageCount', 'DESC').getMany();
  }

  async createIntegrationTemplate(template: Partial<IntegrationTemplate>): Promise<IntegrationTemplate> {
    const entity = this.templateRepo.create(template);
    return this.templateRepo.save(entity);
  }

  getBuiltInConnectorManifest(connectorId: string): ConnectorManifest | undefined {
    return this.builtInConnectors.get(connectorId);
  }

  getAllBuiltInConnectors(): ConnectorManifest[] {
    return Array.from(this.builtInConnectors.values());
  }
}