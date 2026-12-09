import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IntegrationConnector, ConnectorType, ConnectorCategory } from './entities/integration-connector.entity';
import { IntegrationInstance, ConnectorStatus, HealthStatus } from './entities/integration-instance.entity';
import { IntegrationSync } from './entities/integration-sync.entity';
import { IntegrationMapping } from './entities/integration-mapping.entity';

export interface ConnectorSeed {
  name: string;
  type: ConnectorType;
  provider: string;
  category: ConnectorCategory;
  description: string;
  icon: string;
  config_schema: Record<string, any>;
  auth_schema: Record<string, any>;
  default_config: Record<string, any>;
  supported_operations: Array<{ name: string; method: string; endpoint: string; description: string }>;
  supported_events: Array<{ name: string; description: string; payload_schema: Record<string, any> }>;
  rate_limits: { requests_per_minute: number; requests_per_day: number };
  documentation_url: string;
  version: string;
  is_official: boolean;
  rating: number;
  tags: string[];
}

@Injectable()
export class IntegrationHubService implements OnModuleInit {
  private readonly logger = new Logger(IntegrationHubService.name);

  constructor(
    @InjectRepository(IntegrationConnector)
    private readonly connectorRepo: Repository<IntegrationConnector>,
    @InjectRepository(IntegrationInstance)
    private readonly instanceRepo: Repository<IntegrationInstance>,
    @InjectRepository(IntegrationSync)
    private readonly syncRepo: Repository<IntegrationSync>,
    @InjectRepository(IntegrationMapping)
    private readonly mappingRepo: Repository<IntegrationMapping>,
  ) {}

  async onModuleInit() {
    try {
      await this.seedPrebuiltConnectors();
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // ========================================================================
  // Connectors (templates)
  // ========================================================================

  async listConnectors(filters: {
    search?: string; type?: string; category?: string; status?: string; page?: number; limit?: number;
  } = {}): Promise<{ data: Array<IntegrationConnector & { status: string }>; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(Number(filters.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
    const query = this.connectorRepo.createQueryBuilder('connector');
    if (filters.status === 'active') query.andWhere('connector.is_active = true');
    else if (filters.status === 'paused') query.andWhere('connector.is_active = false');
    else if (filters.status) query.andWhere('1 = 0');
    else query.andWhere('connector.is_active = true');
    if (filters.type) query.andWhere('connector.type = :type', { type: filters.type });
    if (filters.category) query.andWhere('connector.category = :category', { category: filters.category });
    if (filters.search?.trim()) {
      query.andWhere('(connector.name ILIKE :search OR connector.provider ILIKE :search)', { search: `%${filters.search.trim()}%` });
    }
    query.orderBy('connector.category', 'ASC').addOrderBy('connector.install_count', 'DESC').addOrderBy('connector.name', 'ASC');
    query.skip((page - 1) * limit).take(limit);
    const [data, total] = await query.getManyAndCount();
    return { data: data.map(connector => ({ ...connector, status: connector.is_active ? 'active' : 'paused' })), total, page, limit };
  }

  async getConnector(id: string): Promise<IntegrationConnector> {
    const connector = await this.connectorRepo.findOne({ where: { id } });
    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }

  async createConnector(data: Partial<IntegrationConnector>): Promise<IntegrationConnector> {
    const connector = this.connectorRepo.create({
      ...data,
      category: data.category ?? 'custom',
      is_active: data.is_active ?? true,
      install_count: data.install_count ?? 0,
      rating: data.rating ?? null,
    });
    return this.connectorRepo.save(connector);
  }

  // ========================================================================
  // Instances
  // ========================================================================

  async listInstances(organizationId: string, filters: {
    search?: string; status?: string; connector_id?: string; page?: number; limit?: number;
  } = {}): Promise<{ data: IntegrationInstance[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(Number(filters.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
    const query = this.instanceRepo.createQueryBuilder('instance')
      .where('instance.organization_id = :organizationId', { organizationId });
    if (filters.status) query.andWhere('instance.status = :status', { status: filters.status });
    if (filters.connector_id) query.andWhere('instance.connector_id = :connectorId', { connectorId: filters.connector_id });
    if (filters.search?.trim()) {
      query.andWhere('(instance.name ILIKE :search OR instance.connector_name ILIKE :search OR instance.connector_provider ILIKE :search)', { search: `%${filters.search.trim()}%` });
    }
    query.orderBy('instance.updated_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [data, total] = await query.getManyAndCount();
    return { data, total, page, limit };
  }

  async getInstance(organizationId: string, instanceId: string): Promise<IntegrationInstance> {
    const instance = await this.instanceRepo.findOne({
      where: { id: instanceId, organization_id: organizationId },
    });
    if (!instance) throw new NotFoundException('Integration instance not found');
    return instance;
  }

  async installConnector(
    organizationId: string,
    connectorId: string,
    data: {
      name: string;
      config?: Record<string, any>;
      credentials?: Record<string, any>;
      field_mappings?: Record<string, any>;
      sync_config?: {
        enabled: boolean;
        interval_minutes: number;
        direction: 'inbound' | 'outbound' | 'bidirectional';
      };
      webhook_config?: {
        url: string;
        secret: string;
        events: string[];
      };
    },
  ): Promise<IntegrationInstance> {
    const connector = await this.connectorRepo.findOne({ where: { id: connectorId } });
    if (!connector) throw new NotFoundException('Connector not found');

    const instance = this.instanceRepo.create({
      organization_id: organizationId,
      connector_id: connectorId,
      connector_name: connector.name,
      connector_type: connector.type,
      connector_provider: connector.provider,
      name: data.name,
      status: 'draft',
      config: data.config ?? connector.default_config ?? {},
      credentials: data.credentials ?? {},
      field_mappings: data.field_mappings ?? {},
      sync_config: data.sync_config ?? {
        enabled: false,
        interval_minutes: 60,
        direction: 'bidirectional',
      },
      webhook_config: data.webhook_config ?? {
        url: '',
        secret: '',
        events: [],
      },
      health_status: 'down',
    });

    const saved = await this.instanceRepo.save(instance);

    // Increment install count
    connector.install_count = (connector.install_count || 0) + 1;
    await this.connectorRepo.save(connector);

    return saved;
  }

  async updateInstance(
    organizationId: string,
    instanceId: string,
    data: Partial<IntegrationInstance>,
  ): Promise<IntegrationInstance> {
    const instance = await this.getInstance(organizationId, instanceId);
    Object.assign(instance, data);
    return this.instanceRepo.save(instance);
  }

  async deleteInstance(organizationId: string, instanceId: string): Promise<void> {
    const instance = await this.getInstance(organizationId, instanceId);
    await this.instanceRepo.remove(instance);
  }

  // ========================================================================
  // Test connection & sync
  // ========================================================================

  async testConnection(organizationId: string, instanceId: string): Promise<{
    instanceId: string;
    healthy: boolean;
    latency_ms: number;
    error?: string;
  }> {
    const instance = await this.getInstance(organizationId, instanceId);
    const start = Date.now();
    let healthy = false;
    let error: string | undefined;

    try {
      // Best-effort connectivity probe against the configured base URL.
      const baseUrl = (instance.config as any)?.base_url || (instance.config as any)?.url;
      if (baseUrl) {
        const fetch = (globalThis as any).fetch;
        if (fetch) {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);
          await fetch(`${baseUrl}/health`, {
            method: 'GET',
            signal: controller.signal,
          });
          clearTimeout(timeout);
          healthy = true;
        }
      } else {
        healthy = true; // No endpoint configured: treat as locally configured
      }
    } catch (err: any) {
      error = err.message;
    }

    const latencyMs = Date.now() - start;
    instance.health_status = healthy ? 'healthy' : 'degraded';
    instance.last_error = error;
    await this.instanceRepo.save(instance);

    return { instanceId: instance.id, healthy, latency_ms: latencyMs, error };
  }

  async syncInstance(organizationId: string, instanceId: string): Promise<IntegrationSync> {
    const instance = await this.getInstance(organizationId, instanceId);
    const sync = this.syncRepo.create({
      organization_id: organizationId,
      instance_id: instanceId,
      status: 'running',
      records_processed: 0,
      records_succeeded: 0,
      records_failed: 0,
      started_at: new Date(),
    });
    const savedSync = await this.syncRepo.save(sync);

    try {
      // Placeholder sync: in production this calls the connector's sync operations.
      instance.last_sync_at = new Date();
      instance.last_successful_sync_at = new Date();
      instance.consecutive_failures = 0;
      instance.last_error = null;
      instance.health_status = 'healthy';

      savedSync.status = 'completed';
      savedSync.records_processed = 0;
      savedSync.records_succeeded = 0;
      savedSync.records_failed = 0;
      savedSync.completed_at = new Date();

      await this.instanceRepo.save(instance);
      await this.syncRepo.save(savedSync);
      return savedSync;
    } catch (err: any) {
      instance.consecutive_failures = (instance.consecutive_failures || 0) + 1;
      instance.last_error = err.message;
      instance.health_status = 'degraded';

      savedSync.status = 'failed';
      savedSync.error_message = err.message;
      savedSync.completed_at = new Date();

      await this.instanceRepo.save(instance);
      await this.syncRepo.save(savedSync);
      throw err;
    }
  }

  async listSyncs(organizationId: string, instanceId?: string, limit = 50): Promise<IntegrationSync[]> {
    const where: any = { organization_id: organizationId };
    if (instanceId) where.instance_id = instanceId;
    return this.syncRepo.find({
      where,
      order: { started_at: 'DESC' },
      take: limit,
    });
  }

  // ========================================================================
  // Mappings
  // ========================================================================

  async listMappings(organizationId: string, instanceId: string): Promise<IntegrationMapping[]> {
    return this.mappingRepo.find({
      where: { organization_id: organizationId, instance_id: instanceId },
      order: { source_field: 'ASC' },
    });
  }

  async createMapping(
    organizationId: string,
    instanceId: string,
    data: { source_field: string; target_field: string; transform?: string },
  ): Promise<IntegrationMapping> {
    const instance = await this.getInstance(organizationId, instanceId);
    const mapping = this.mappingRepo.create({
      organization_id: organizationId,
      instance_id: instanceId,
      source_field: data.source_field,
      target_field: data.target_field,
      transform: data.transform ?? null,
    });
    return this.mappingRepo.save(mapping);
  }

  // ========================================================================
  // Seeding
  // ========================================================================

  private async seedPrebuiltConnectors(): Promise<void> {
    const seeds: ConnectorSeed[] = [
      {
        name: 'Salesforce CRM',
        type: 'crm',
        provider: 'salesforce',
        category: 'prebuilt',
        description: 'Sync accounts, contacts, leads, and opportunities with Salesforce.',
        icon: 'CloudOutlined',
        config_schema: {
          type: 'object',
          properties: {
            base_url: { type: 'string', title: 'Instance URL' },
            api_version: { type: 'string', title: 'API Version', default: 'v59.0' },
          },
          required: ['base_url'],
        },
        auth_schema: {
          type: 'object',
          properties: {
            client_id: { type: 'string' },
            client_secret: { type: 'string' },
            username: { type: 'string' },
            password: { type: 'string' },
            security_token: { type: 'string' },
          },
          required: ['client_id', 'client_secret', 'username', 'password'],
        },
        default_config: { base_url: '', api_version: 'v59.0' },
        supported_operations: [
          { name: 'Query Records', method: 'GET', endpoint: '/services/data/{version}/query', description: 'Run SOQL queries' },
          { name: 'Create Record', method: 'POST', endpoint: '/services/data/{version}/sobjects/{object}', description: 'Create a record' },
          { name: 'Update Record', method: 'PATCH', endpoint: '/services/data/{version}/sobjects/{object}/{id}', description: 'Update a record' },
        ],
        supported_events: [
          { name: 'record.created', description: 'A record is created', payload_schema: { object: 'string', id: 'string' } },
          { name: 'record.updated', description: 'A record is updated', payload_schema: { object: 'string', id: 'string' } },
        ],
        rate_limits: { requests_per_minute: 100, requests_per_day: 10000 },
        documentation_url: 'https://developer.salesforce.com/docs',
        version: '1.0.0',
        is_official: true,
        rating: 4.8,
        tags: ['crm', 'salesforce', 'prebuilt'],
      },
      {
        name: 'SAP ERP',
        type: 'erp',
        provider: 'sap',
        category: 'prebuilt',
        description: 'Connect to SAP S/4HANA or ECC for master data and transactional sync.',
        icon: 'ServerOutlined',
        config_schema: {
          type: 'object',
          properties: {
            base_url: { type: 'string', title: 'SAP Gateway URL' },
            client: { type: 'string', title: 'Client (MANDT)' },
            language: { type: 'string', title: 'Language', default: 'EN' },
          },
          required: ['base_url', 'client'],
        },
        auth_schema: {
          type: 'object',
          properties: { username: { type: 'string' }, password: { type: 'string' } },
          required: ['username', 'password'],
        },
        default_config: { base_url: '', client: '100', language: 'EN' },
        supported_operations: [
          { name: 'Read BAPI', method: 'GET', endpoint: '/sap/opu/odata/{service}', description: 'Read OData entity' },
          { name: 'Call Function', method: 'POST', endpoint: '/sap/bc/rfc', description: 'Execute RFC function' },
        ],
        supported_events: [],
        rate_limits: { requests_per_minute: 60, requests_per_day: 5000 },
        documentation_url: 'https://help.sap.com/docs',
        version: '1.0.0',
        is_official: true,
        rating: 4.6,
        tags: ['erp', 'sap', 'prebuilt'],
      },
      {
        name: 'Shopify',
        type: 'ecommerce',
        provider: 'shopify',
        category: 'prebuilt',
        description: 'Sync products, orders, customers, and inventory with Shopify.',
        icon: 'ShoppingCartOutlined',
        config_schema: {
          type: 'object',
          properties: {
            shop_domain: { type: 'string', title: 'Shop Domain' },
            api_version: { type: 'string', title: 'API Version', default: '2024-01' },
          },
          required: ['shop_domain'],
        },
        auth_schema: {
          type: 'object',
          properties: { access_token: { type: 'string' } },
          required: ['access_token'],
        },
        default_config: { shop_domain: '', api_version: '2024-01' },
        supported_operations: [
          { name: 'List Products', method: 'GET', endpoint: '/admin/api/{version}/products.json', description: 'List products' },
          { name: 'List Orders', method: 'GET', endpoint: '/admin/api/{version}/orders.json', description: 'List orders' },
        ],
        supported_events: [
          { name: 'order.created', description: 'An order is created', payload_schema: { order_id: 'string' } },
          { name: 'product.updated', description: 'A product is updated', payload_schema: { product_id: 'string' } },
        ],
        rate_limits: { requests_per_minute: 40, requests_per_day: 2000 },
        documentation_url: 'https://shopify.dev/docs',
        version: '1.0.0',
        is_official: true,
        rating: 4.9,
        tags: ['ecommerce', 'shopify', 'prebuilt'],
      },
      {
        name: 'QuickBooks Online',
        type: 'accounting',
        provider: 'quickbooks',
        category: 'prebuilt',
        description: 'Sync customers, invoices, payments, and chart of accounts with QuickBooks.',
        icon: 'BankOutlined',
        config_schema: {
          type: 'object',
          properties: {
            realm_id: { type: 'string', title: 'Realm ID' },
            environment: { type: 'string', title: 'Environment', default: 'sandbox' },
          },
          required: ['realm_id'],
        },
        auth_schema: {
          type: 'object',
          properties: { access_token: { type: 'string' }, refresh_token: { type: 'string' } },
          required: ['access_token'],
        },
        default_config: { realm_id: '', environment: 'sandbox' },
        supported_operations: [
          { name: 'Query', method: 'GET', endpoint: '/v3/company/{realm_id}/query', description: 'Run QuickBooks query' },
          { name: 'Create Invoice', method: 'POST', endpoint: '/v3/company/{realm_id}/invoice', description: 'Create an invoice' },
        ],
        supported_events: [],
        rate_limits: { requests_per_minute: 60, requests_per_day: 5000 },
        documentation_url: 'https://developer.intuit.com',
        version: '1.0.0',
        is_official: true,
        rating: 4.7,
        tags: ['accounting', 'quickbooks', 'prebuilt'],
      },
      {
        name: 'Stripe',
        type: 'payment',
        provider: 'stripe',
        category: 'prebuilt',
        description: 'Sync customers, payments, subscriptions, and payouts with Stripe.',
        icon: 'CreditCardOutlined',
        config_schema: {
          type: 'object',
          properties: { api_version: { type: 'string', title: 'API Version', default: '2024-06' } },
        },
        auth_schema: {
          type: 'object',
          properties: { api_key: { type: 'string' } },
          required: ['api_key'],
        },
        default_config: { api_version: '2024-06' },
        supported_operations: [
          { name: 'List Customers', method: 'GET', endpoint: '/v1/customers', description: 'List Stripe customers' },
          { name: 'List Charges', method: 'GET', endpoint: '/v1/charges', description: 'List charges' },
        ],
        supported_events: [
          { name: 'payment.succeeded', description: 'A payment succeeded', payload_schema: { charge_id: 'string' } },
        ],
        rate_limits: { requests_per_minute: 100, requests_per_day: 10000 },
        documentation_url: 'https://stripe.com/docs',
        version: '1.0.0',
        is_official: true,
        rating: 4.9,
        tags: ['payment', 'stripe', 'prebuilt'],
      },
      {
        name: 'Razorpay',
        type: 'payment',
        provider: 'razorpay',
        category: 'prebuilt',
        description: 'Sync customers, orders, payments, and refunds with Razorpay.',
        icon: 'CreditCardOutlined',
        config_schema: { type: 'object', properties: {} },
        auth_schema: {
          type: 'object',
          properties: { key_id: { type: 'string' }, key_secret: { type: 'string' } },
          required: ['key_id', 'key_secret'],
        },
        default_config: {},
        supported_operations: [
          { name: 'List Orders', method: 'GET', endpoint: '/v1/orders', description: 'List Razorpay orders' },
          { name: 'List Payments', method: 'GET', endpoint: '/v1/payments', description: 'List payments' },
        ],
        supported_events: [],
        rate_limits: { requests_per_minute: 100, requests_per_day: 10000 },
        documentation_url: 'https://razorpay.com/docs',
        version: '1.0.0',
        is_official: true,
        rating: 4.8,
        tags: ['payment', 'razorpay', 'prebuilt'],
      },
      {
        name: 'Amazon Selling Partner',
        type: 'marketplace',
        provider: 'amazon',
        category: 'prebuilt',
        description: 'Sync orders, inventory, and reports with Amazon SP-API.',
        icon: 'GlobalOutlined',
        config_schema: {
          type: 'object',
          properties: {
            region: { type: 'string', title: 'Region', default: 'us-east-1' },
            marketplace_id: { type: 'string', title: 'Marketplace ID' },
          },
          required: ['marketplace_id'],
        },
        auth_schema: {
          type: 'object',
          properties: {
            client_id: { type: 'string' },
            client_secret: { type: 'string' },
            refresh_token: { type: 'string' },
            aws_access_key: { type: 'string' },
            aws_secret_key: { type: 'string' },
            role_arn: { type: 'string' },
          },
          required: ['client_id', 'client_secret', 'refresh_token'],
        },
        default_config: { region: 'us-east-1', marketplace_id: '' },
        supported_operations: [
          { name: 'List Orders', method: 'GET', endpoint: '/orders/v0/orders', description: 'List Amazon orders' },
          { name: 'List Inventory', method: 'GET', endpoint: '/listings/v0/listings', description: 'List inventory' },
        ],
        supported_events: [
          { name: 'order.created', description: 'An Amazon order is created', payload_schema: { order_id: 'string' } },
        ],
        rate_limits: { requests_per_minute: 30, requests_per_day: 1000 },
        documentation_url: 'https://developer.amazonservices.com',
        version: '1.0.0',
        is_official: true,
        rating: 4.5,
        tags: ['marketplace', 'amazon', 'prebuilt'],
      },
      {
        name: 'eBay',
        type: 'marketplace',
        provider: 'ebay',
        category: 'prebuilt',
        description: 'Sync orders and inventory with eBay.',
        icon: 'GlobalOutlined',
        config_schema: {
          type: 'object',
          properties: { environment: { type: 'string', title: 'Environment', default: 'sandbox' } },
        },
        auth_schema: {
          type: 'object',
          properties: { app_id: { type: 'string' }, cert_id: { type: 'string' }, access_token: { type: 'string' } },
          required: ['app_id', 'cert_id', 'access_token'],
        },
        default_config: { environment: 'sandbox' },
        supported_operations: [
          { name: 'List Orders', method: 'GET', endpoint: '/sell/fulfillment/v1/order', description: 'List eBay orders' },
        ],
        supported_events: [],
        rate_limits: { requests_per_minute: 60, requests_per_day: 5000 },
        documentation_url: 'https://developer.ebay.com',
        version: '1.0.0',
        is_official: true,
        rating: 4.4,
        tags: ['marketplace', 'ebay', 'prebuilt'],
      },
    ];

    for (const seed of seeds) {
      const exists = await this.connectorRepo.findOne({
        where: { name: seed.name, provider: seed.provider },
      });
      if (!exists) {
        await this.connectorRepo.save(this.connectorRepo.create(seed));
      }
    }
    this.logger.log(`Seeded ${seeds.length} pre-built integration connectors`);
  }
}
