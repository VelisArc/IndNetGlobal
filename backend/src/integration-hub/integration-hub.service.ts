import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
// TaxInvoice is the canonical invoice record used by the compliance module.
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { InventoryItem } from '../inventory/entities';
import { Shipment } from '../shipment/entities/shipment.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import {
  Integration,
  IntegrationType,
  IntegrationProvider,
  IntegrationStatus,
  SyncDirection,
  SyncStatus,
  DataEntityType,
  IntegrationSync,
  IntegrationMapping,
  IntegrationTemplate,
  IntegrationWebhook,
  IntegrationEventLog as IntegrationLog,
} from './entities/integration.entity';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';

interface SyncJob {
  integrationId: string;
  entityType: DataEntityType;
  direction: SyncDirection;
  filterCriteria?: Record<string, any>;
  syncOptions?: Record<string, any>;
  isManual: boolean;
  triggeredBy: string;
}

interface ProviderAdapter {
  authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }>;
  fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]>;
  createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any>;
  updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any>;
  deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void>;
  testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean>;
  getSupportedEntities(): DataEntityType[];
  getSupportedOperations(): Record<string, any>;
}

@Injectable()
export class IntegrationHubService implements OnModuleInit {
  private readonly logger = new Logger(IntegrationHubService.name);
  private providerAdapters = new Map<IntegrationProvider, ProviderAdapter>();
  private syncQueue: SyncJob[] = [];
  private processingSyncs = new Set<string>();

  constructor(
    @InjectRepository(Integration)
    private readonly integrationRepo: Repository<Integration>,
    @InjectRepository(IntegrationSync)
    private readonly syncRepo: Repository<IntegrationSync>,
    @InjectRepository(IntegrationMapping)
    private readonly mappingRepo: Repository<IntegrationMapping>,
    @InjectRepository(IntegrationLog)
    private readonly logRepo: Repository<IntegrationLog>,
    @InjectRepository(IntegrationTemplate)
    private readonly templateRepo: Repository<IntegrationTemplate>,
    @InjectRepository(IntegrationWebhook)
    private readonly webhookRepo: Repository<IntegrationWebhook>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(TaxInvoice)
    private readonly invoiceRepo: Repository<TaxInvoice>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeProviderAdapters();
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.loadTemplates();
    } catch (error) {
      this.logger.warn(
        `Skipping initial integration hub templates load: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private initializeProviderAdapters(): void {
    // Register built-in provider adapters
    this.providerAdapters.set(IntegrationProvider.SAP, new SapAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.ORACLE, new OracleAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.NETSUITE, new NetSuiteAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.MICROSOFT_DYNAMICS, new MicrosoftDynamicsAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.SHOPIFY, new ShopifyAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.RAZORPAY, new RazorpayAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.STRIPE, new StripeAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.SHIPROCKET, new ShiprocketAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.DELHIVERY, new DelhiveryAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.CLEARTAX, new ClearTaxAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.GSTN, new GstnAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.SALESFORCE, new SalesforceAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.HUBSPOT, new HubSpotAdapter(this.httpService, this.configService));
    this.providerAdapters.set(IntegrationProvider.CUSTOM, new CustomAdapter(this.httpService, this.configService));
  }

  private async loadTemplates(): Promise<void> {
    // Load default templates if not exist
    const defaultTemplates = this.getDefaultTemplates();
    for (const template of defaultTemplates) {
      const existing = await this.templateRepo.findOne({
        where: { type: template.type, provider: template.provider, version: template.version },
      });
      if (!existing) {
        await this.templateRepo.save(template);
      }
    }
  }

  private getDefaultTemplates(): DeepPartial<IntegrationTemplate>[] {
    return [
      {
        type: IntegrationType.ERP,
        provider: IntegrationProvider.SAP,
        name: 'SAP S/4HANA Integration',
        description: 'Standard SAP S/4HANA integration for procurement and finance',
        default_config: {
          base_url: '',
          client: '',
          use_oauth: true,
        },
        required_credentials: {
          client_id: 'string',
          client_secret: 'string',
          certificate: 'string (optional)',
        },
        default_field_mappings: {
          product: {
            external_id: 'MATNR',
            name: 'MAKTX',
            description: 'MAKTX',
            sku: 'MATNR',
            unit_price: 'PRDHA',
            category: 'MATKL',
            uom: 'MEINS',
          },
          purchase_order: {
            external_id: 'EBELN',
            supplier_id: 'LIFNR',
            order_date: 'BEDAT',
            delivery_date: 'EINDT',
            total_amount: 'NETWR',
            currency: 'WAERS',
          },
        },
        supported_entities: [
          DataEntityType.PRODUCT,
          DataEntityType.CATEGORY,
          DataEntityType.SUPPLIER,
          DataEntityType.PURCHASE_ORDER,
          DataEntityType.INVOICE,
          DataEntityType.INVENTORY,
        ],
        is_public: true,
        is_active: true,
        version: 1,
      },
      {
        type: IntegrationType.ERP,
        provider: IntegrationProvider.NETSUITE,
        name: 'NetSuite Integration',
        description: 'Oracle NetSuite ERP integration',
        default_config: {
          account_id: '',
          use_token_based_auth: true,
        },
        required_credentials: {
          consumer_key: 'string',
          consumer_secret: 'string',
          token_id: 'string',
          token_secret: 'string',
        },
        default_field_mappings: {
          product: {
            external_id: 'internalid',
            name: 'displayname',
            description: 'salesdescription',
            sku: 'itemid',
            unit_price: 'baseprice',
            category: 'custitem_category',
            uom: 'unitstype',
          },
        },
        supported_entities: [
          DataEntityType.PRODUCT,
          DataEntityType.CATEGORY,
          DataEntityType.CUSTOMER,
          DataEntityType.SUPPLIER,
          DataEntityType.SALES_ORDER,
          DataEntityType.PURCHASE_ORDER,
          DataEntityType.INVOICE,
          DataEntityType.INVENTORY,
        ],
        is_public: true,
        is_active: true,
        version: 1,
      },
      {
        type: IntegrationType.ECOMMERCE,
        provider: IntegrationProvider.SHOPIFY,
        name: 'Shopify Integration',
        description: 'Shopify e-commerce platform integration',
        default_config: {
          shop_domain: '',
          api_version: '2024-01',
        },
        required_credentials: {
          access_token: 'string',
        },
        default_field_mappings: {
          product: {
            external_id: 'id',
            name: 'title',
            description: 'body_html',
            sku: 'variants[0].sku',
            unit_price: 'variants[0].price',
            category: 'product_type',
            uom: 'variants[0].unit_measurement',
          },
        },
        supported_entities: [
          DataEntityType.PRODUCT,
          DataEntityType.CATEGORY,
          DataEntityType.CUSTOMER,
          DataEntityType.SALES_ORDER,
          DataEntityType.INVENTORY,
        ],
        is_public: true,
        is_active: true,
        version: 1,
      },
      {
        type: IntegrationType.LOGISTICS,
        provider: IntegrationProvider.SHIPROCKET,
        name: 'Shiprocket Integration',
        description: 'Shiprocket logistics and shipping integration',
        default_config: {
          base_url: 'https://apiv2.shiprocket.in/v1/external',
        },
        required_credentials: {
          email: 'string',
          password: 'string',
        },
        default_field_mappings: {
          shipment: {
            external_id: 'id',
            tracking_number: 'tracking_number',
            status: 'status',
            carrier: 'courier_name',
            shipped_date: 'shipped_date',
            delivered_date: 'delivered_date',
          },
        },
        supported_entities: [DataEntityType.SHIPMENT],
        is_public: true,
        is_active: true,
        version: 1,
      },
      {
        type: IntegrationType.TAX,
        provider: IntegrationProvider.GSTN,
        name: 'GSTN Integration',
        description: 'Government GST Network integration for e-invoicing and returns',
        default_config: {
          base_url: 'https://api.gst.gov.in',
          environment: 'sandbox',
        },
        required_credentials: {
          gstin: 'string',
          client_id: 'string',
          client_secret: 'string',
          auth_token: 'string',
        },
        default_field_mappings: {
          invoice: {
            external_id: 'irn',
            invoice_number: 'doc_num',
            invoice_date: 'doc_date',
            supplier_gstin: 'supplier_gstin',
            buyer_gstin: 'buyer_gstin',
            total_value: 'total_value',
            taxable_value: 'taxable_value',
            igst: 'igst',
            cgst: 'cgst',
            sgst: 'sgst',
          },
        },
        supported_entities: [DataEntityType.INVOICE, DataEntityType.TAX_RATE],
        is_public: true,
        is_active: true,
        version: 1,
      },
    ];
  }

  // ==================== INTEGRATION MANAGEMENT ====================

  async createIntegration(
    organizationId: string,
    userId: string,
    data: {
      type: IntegrationType;
      provider: IntegrationProvider;
      name: string;
      description?: string;
      config?: Record<string, any>;
      credentials?: Record<string, any>;
      fieldMappings?: Record<string, any>;
      transformRules?: Record<string, any>;
      filters?: Record<string, any>;
      scheduleConfig?: Record<string, any>;
      webhookConfig?: Record<string, any>;
      templateId?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<Integration> {
    await this.validateOrgAccess(userId, organizationId);

    // If template provided, merge with template defaults
    if (data.templateId) {
      const template = await this.templateRepo.findOne({ where: { id: data.templateId } });
      if (template) {
        data.config = { ...template.default_config, ...data.config };
        data.fieldMappings = { ...template.default_field_mappings, ...data.fieldMappings };
        data.transformRules = { ...template.default_transform_rules, ...data.transformRules };
      }
    }

    // Encrypt credentials
    let encryptedCredentials: Record<string, any> = {};
    if (data.credentials) {
      for (const [key, value] of Object.entries(data.credentials)) {
        encryptedCredentials[key] = await this.cryptoService.encrypt(String(value));
      }
    }

    const integration = this.integrationRepo.create({
      organization_id: organizationId,
      type: data.type,
      provider: data.provider,
      name: data.name,
      description: data.description,
      status: IntegrationStatus.PENDING_CONFIG,
      config: data.config || {},
      credentials: encryptedCredentials,
      field_mappings: data.fieldMappings || {},
      transform_rules: data.transformRules || {},
      filters: data.filters || {},
      schedule_config: data.scheduleConfig || {},
      webhook_config: data.webhookConfig || {},
      is_active: true,
      created_by: userId,
      metadata: data.metadata,
    });

    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'integration_created',
      resource_type: 'integration',
      resource_id: saved.id,
      metadata: { type: data.type, provider: data.provider },
    });

    return saved;
  }

  async getIntegrations(
    organizationId: string,
    filters?: {
      type?: IntegrationType;
      provider?: IntegrationProvider;
      status?: IntegrationStatus;
      isActive?: boolean;
    },
  ): Promise<Integration[]> {
    const qb = this.integrationRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.creator', 'creator')
      .where('i.organization_id = :orgId', { org_id: organizationId });

    if (filters?.type) qb.andWhere('i.type = :type', { type: filters.type });
    if (filters?.provider) qb.andWhere('i.provider = :provider', { provider: filters.provider });
    if (filters?.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters?.isActive !== undefined) qb.andWhere('i.is_active = :isActive', { is_active: filters.isActive });

    return qb.orderBy('i.created_at', 'DESC').getMany();
  }

  async getIntegrationById(organizationId: string, integrationId: string): Promise<Integration> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
      relations: ['creator', 'updater', 'syncs', 'mappings', 'webhooks'],
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    // Decrypt credentials for display (mask sensitive values)
    if (integration.credentials) {
      const masked: Record<string, any> = {};
      for (const [key, value] of Object.entries(integration.credentials)) {
        masked[key] = '***MASKED***';
      }
      integration.credentials = masked;
    }

    return integration;
  }

  async updateIntegration(
    organizationId: string,
    integrationId: string,
    userId: string,
    data: Partial<Integration>,
  ): Promise<Integration> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    // Handle credentials encryption
    if (data.credentials) {
      const encrypted: Record<string, any> = {};
      for (const [key, value] of Object.entries(data.credentials)) {
        encrypted[key] = await this.cryptoService.encrypt(String(value));
      }
      data.credentials = encrypted;
    }

    Object.assign(integration, data);
    integration.updated_by = userId;

    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'integration_updated',
      resource_type: 'integration',
      resource_id: integrationId,
      metadata: data,
    });

    return saved;
  }

  async testIntegrationConnection(organizationId: string, integrationId: string): Promise<{ success: boolean; message: string }> {
    const integration = await this.getIntegrationById(organizationId, integrationId);

    // Decrypt credentials for testing
    const decryptedCredentials: Record<string, string> = {};
    if (integration.credentials) {
      for (const [key, value] of Object.entries(integration.credentials)) {
        if (value !== '***MASKED***') {
          decryptedCredentials[key] = await this.cryptoService.decrypt(value);
        }
      }
    }

    const adapter = this.providerAdapters.get(integration.provider);
    if (!adapter) {
      return { success: false, message: `No adapter found for provider ${integration.provider}` };
    }

    try {
      const success = await adapter.testConnection(integration.config, decryptedCredentials);
      return { success, message: success ? 'Connection successful' : 'Connection failed' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  async activateIntegration(organizationId: string, integrationId: string, userId: string): Promise<Integration> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    // Test connection first
    const test = await this.testIntegrationConnection(organizationId, integrationId);
    if (!test.success) {
      throw new BadRequestException(`Cannot activate: ${test.message}`);
    }

    integration.status = IntegrationStatus.ACTIVE;
    integration.updated_by = userId;

    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'integration_activated',
      resource_type: 'integration',
      resource_id: integrationId,
    });

    this.eventEmitter.emit('integration.activated', { integration: saved, organizationId });

    return saved;
  }

  async pauseIntegration(organizationId: string, integrationId: string, userId: string): Promise<Integration> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    integration.status = IntegrationStatus.PAUSED;
    integration.updated_by = userId;

    const saved = await this.integrationRepo.save(integration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'integration_paused',
      resource_type: 'integration',
      resource_id: integrationId,
    });

    return saved;
  }

  // ==================== SYNC MANAGEMENT ====================

  async triggerSync(
    organizationId: string,
    integrationId: string,
    userId: string,
    data: {
      entityType: DataEntityType;
      direction: SyncDirection;
      filterCriteria?: Record<string, any>;
      syncOptions?: Record<string, any>;
    },
  ): Promise<IntegrationSync> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    if (integration.status !== IntegrationStatus.ACTIVE) {
      throw new BadRequestException('Integration must be active to sync');
    }

    const adapter = this.providerAdapters.get(integration.provider);
    if (!adapter) {
      throw new BadRequestException(`No adapter for provider ${integration.provider}`);
    }

    const supportedEntities = adapter.getSupportedEntities();
    if (!supportedEntities.includes(data.entityType)) {
      throw new BadRequestException(`Entity type ${data.entityType} not supported by ${integration.provider}`);
    }

    const sync = this.syncRepo.create({
      integration_id: integrationId,
      organization_id: organizationId,
      entity_type: data.entityType,
      direction: data.direction,
      status: SyncStatus.PENDING,
      filter_criteria: data.filterCriteria,
      sync_options: data.syncOptions,
      triggered_by: userId,
      is_manual: true,
    });

    const saved = await this.syncRepo.save(sync);

    // Queue for processing
    this.syncQueue.push({
      integrationId,
      entityType: data.entityType,
      direction: data.direction,
      filterCriteria: data.filterCriteria,
      syncOptions: data.syncOptions,
      isManual: true,
      triggeredBy: userId,
    });

    this.processSyncQueue().catch((err) => {
      this.logger.error(`Sync queue processing failed: ${err.message}`);
    });

    return saved;
  }

  async getSyncs(
    organizationId: string,
    filters?: {
      integrationId?: string;
      entityType?: DataEntityType;
      status?: SyncStatus;
      fromDate?: Date;
      toDate?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: IntegrationSync[]; total: number }> {
    const qb = this.syncRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.integration', 'i')
      .leftJoinAndSelect('s.triggerer', 'u')
      .where('s.organization_id = :orgId', { org_id: organizationId });

    if (filters?.integrationId) qb.andWhere('s.integration_id = :integrationId', { integrationId: filters.integrationId });
    if (filters?.entityType) qb.andWhere('s.entity_type = :entityType', { entityType: filters.entityType });
    if (filters?.status) qb.andWhere('s.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('s.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('s.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('s.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  private async processSyncQueue(): Promise<void> {
    while (this.syncQueue.length > 0) {
      const job = this.syncQueue.shift()!;
      const syncKey = `${job.integrationId}-${job.entityType}-${job.direction}`;

      if (this.processingSyncs.has(syncKey)) {
        // Re-queue for later
        this.syncQueue.push(job);
        await new Promise((resolve) => setTimeout(resolve, 5000));
        continue;
      }

      this.processingSyncs.add(syncKey);

      try {
        await this.executeSync(job);
      } catch (error) {
        this.logger.error(`Sync execution failed: ${error.message}`);
      } finally {
        this.processingSyncs.delete(syncKey);
      }
    }
  }

  private async executeSync(job: SyncJob): Promise<void> {
    const integration = await this.integrationRepo.findOne({ where: { id: job.integrationId } });
    if (!integration) return;

    // Find the sync record
    const sync = await this.syncRepo.findOne({
      where: {
        integration_id: job.integrationId,
        entity_type: job.entityType,
        direction: job.direction,
        status: SyncStatus.PENDING,
        triggered_by: job.triggeredBy,
      },
      order: { created_at: 'DESC' },
    });

    if (!sync) return;

    sync.status = SyncStatus.RUNNING;
    sync.started_at = new Date();
    await this.syncRepo.save(sync);

    const adapter = this.providerAdapters.get(integration.provider);
    if (!adapter) {
      sync.status = SyncStatus.FAILED;
      sync.error_summary = `No adapter for provider ${integration.provider}`;
      await this.syncRepo.save(sync);
      return;
    }

    // Decrypt credentials
    const decryptedCredentials: Record<string, string> = {};
    if (integration.credentials) {
      for (const [key, value] of Object.entries(integration.credentials)) {
        if (value !== '***MASKED***') {
          decryptedCredentials[key] = await this.cryptoService.decrypt(value);
        }
      }
    }

    try {
      // Authenticate
      const auth = await adapter.authenticate(integration.config, decryptedCredentials);

      let entities: any[] = [];

      if (job.direction === SyncDirection.INBOUND || job.direction === SyncDirection.BIDIRECTIONAL) {
        // Fetch from external system
        entities = await adapter.fetchEntities(job.entityType, integration.config, job.filterCriteria || {});

        sync.total_records = entities.length;

        // Process each entity
        for (const entity of entities) {
          try {
            await this.processInboundEntity(integration, job.entityType, entity, integration.field_mappings);
            sync.successful_records++;
          } catch (error) {
            sync.failed_records++;
            this.logError(integration, sync, job.entityType, entity, error);
          }
          sync.processed_records++;
        }
      }

      if (job.direction === SyncDirection.OUTBOUND || job.direction === SyncDirection.BIDIRECTIONAL) {
        // Push to external system
        const internalEntities = await this.fetchInternalEntities(integration, job.entityType, job.filterCriteria);
        sync.total_records += internalEntities.length;

        for (const entity of internalEntities) {
          try {
            await this.processOutboundEntity(integration, job.entityType, entity, adapter, integration.field_mappings);
            sync.successful_records++;
          } catch (error) {
            sync.failed_records++;
            this.logError(integration, sync, job.entityType, entity, error);
          }
          sync.processed_records++;
        }
      }

      sync.status = sync.failed_records === 0 ? SyncStatus.COMPLETED : SyncStatus.PARTIAL;
      sync.completed_at = new Date();
      sync.duration_seconds = Math.floor((sync.completed_at.getTime() - sync.started_at!.getTime()) / 1000);

      // Update integration last sync time
      integration.last_sync_at = new Date();
      if (sync.status === SyncStatus.COMPLETED) {
        integration.last_successful_sync_at = new Date();
        integration.consecutive_failures = 0;
      } else {
        integration.consecutive_failures++;
        integration.last_error = `Sync completed with ${sync.failed_records} failures`;
      }
      await this.integrationRepo.save(integration);

    } catch (error) {
      sync.status = SyncStatus.FAILED;
      sync.error_summary = error.message;
      sync.completed_at = new Date();
      sync.duration_seconds = Math.floor((sync.completed_at.getTime() - sync.started_at!.getTime()) / 1000);

      integration.consecutive_failures++;
      integration.last_error = error.message;
      await this.integrationRepo.save(integration);
    }

    await this.syncRepo.save(sync);

    this.eventEmitter.emit('integration.sync.completed', { sync, integration, organization_id: integration.organization_id });
  }

  private async processInboundEntity(
    integration: Integration,
    entityType: DataEntityType,
    externalEntity: any,
    fieldMappings: Record<string, any>,
  ): Promise<void> {
    const mapping = fieldMappings[entityType];
    if (!mapping) throw new Error(`No field mapping for ${entityType}`);

    // Extract external ID
    const externalId = this.extractField(externalEntity, mapping.external_id || 'id');
    if (!externalId) throw new Error('External ID not found');

    // Check existing mapping
    let existingMapping = await this.mappingRepo.findOne({
      where: { integration_id: integration.id, entity_type: entityType, external_id: externalId },
    });

    const fieldValues = this.mapFields(externalEntity, mapping);

    if (existingMapping) {
      // Update existing
      existingMapping.field_values = fieldValues;
      existingMapping.last_synced_at = new Date();
      existingMapping.sync_status = 'synced';
      await this.mappingRepo.save(existingMapping);

      // Update internal entity
      await this.updateInternalEntity(entityType, existingMapping.internal_id, fieldValues);
    } else {
      // Create new internal entity
      const internalId = await this.createInternalEntity(entityType, fieldValues, integration.organization_id);

      const newMapping = this.mappingRepo.create({
        integration_id: integration.id,
        entity_type: entityType,
        external_id: externalId,
        internal_id: internalId,
        field_values: fieldValues,
        last_synced_at: new Date(),
        sync_status: 'synced',
      });
      await this.mappingRepo.save(newMapping);
    }
  }

  private async processOutboundEntity(
    integration: Integration,
    entityType: DataEntityType,
    internalEntity: any,
    adapter: ProviderAdapter,
    fieldMappings: Record<string, any>,
  ): Promise<void> {
    const mapping = fieldMappings[entityType];
    if (!mapping) throw new Error(`No field mapping for ${entityType}`);

    // Check existing mapping
    let existingMapping = await this.mappingRepo.findOne({
      where: { integration_id: integration.id, entity_type: entityType, internal_id: internalEntity.id },
    });

    const fieldValues = this.mapInternalToExternal(internalEntity, mapping);

    if (existingMapping && existingMapping.external_id) {
      // Update external entity
      await adapter.updateEntity(entityType, existingMapping.external_id, fieldValues, integration.config);
      existingMapping.last_synced_at = new Date();
      existingMapping.sync_status = 'synced';
      await this.mappingRepo.save(existingMapping);
    } else {
      // Create new external entity
      const externalResult = await adapter.createEntity(entityType, fieldValues, integration.config);
      const externalId = externalResult.id || externalResult.external_id || externalResult[fieldMappings.external_id || 'id'];

      if (existingMapping) {
        existingMapping.external_id = externalId;
        existingMapping.last_synced_at = new Date();
        existingMapping.sync_status = 'synced';
        await this.mappingRepo.save(existingMapping);
      } else {
        const newMapping = this.mappingRepo.create({
          integration_id: integration.id,
          entity_type: entityType,
          external_id: externalId,
          internal_id: internalEntity.id,
          field_values: fieldValues,
          last_synced_at: new Date(),
          sync_status: 'synced',
        });
        await this.mappingRepo.save(newMapping);
      }
    }
  }

  private mapFields(externalEntity: any, mapping: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [internalField, externalPath] of Object.entries(mapping)) {
      if (internalField === 'external_id') continue;
      result[internalField] = this.extractField(externalEntity, externalPath);
    }
    return result;
  }

  private mapInternalToExternal(internalEntity: any, mapping: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [internalField, externalPath] of Object.entries(mapping)) {
      if (internalField === 'external_id') continue;
      result[externalPath] = internalEntity[internalField];
    }
    return result;
  }

  private extractField(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      if (current === null || current === undefined) return undefined;
      // Handle array notation like variants[0].sku
      const arrayMatch = key.match(/^(.+)\[(\d+)\]$/);
      if (arrayMatch) {
        const arr = current[arrayMatch[1]];
        if (Array.isArray(arr)) return arr[parseInt(arrayMatch[2])];
        return undefined;
      }
      return current[key];
    }, obj);
  }

  private async createInternalEntity(entityType: DataEntityType, fieldValues: Record<string, any>, organizationId: string): Promise<string> {
    switch (entityType) {
      case DataEntityType.PRODUCT: {
        const product = this.productRepo.create({
          organization_id: organizationId,
          name: fieldValues.name,
          description: fieldValues.description,
          sku: fieldValues.sku,
          base_price: fieldValues.unit_price,
          is_active: true,
          status: 'active',
        });
        const saved = await this.productRepo.save(product);
        return saved.id;
      }
      case DataEntityType.CATEGORY: {
        const category = this.categoryRepo.create({
          organization_id: organizationId,
          name: fieldValues.name,
          description: fieldValues.description,
          status: 'active',
        });
        const saved = await this.categoryRepo.save(category);
        return saved.id;
      }
      case DataEntityType.SUPPLIER: {
        const supplier = this.supplierRepo.create({
          org_id: organizationId,
          company_name: fieldValues.name,
          city: fieldValues.city,
          state: fieldValues.state,
          country: fieldValues.country,
          verification_details: {
            contact_email: fieldValues.email,
            contact_phone: fieldValues.phone,
            address: fieldValues.address,
          },
        });
        const saved = await this.supplierRepo.save(supplier);
        return saved.id;
      }
      default:
        throw new Error(`Unsupported entity type for creation: ${entityType}`);
    }
  }

  private async updateInternalEntity(entityType: DataEntityType, internalId: string, fieldValues: Record<string, any>): Promise<void> {
    switch (entityType) {
      case DataEntityType.PRODUCT:
        await this.productRepo.update(internalId, {
          name: fieldValues.name,
          description: fieldValues.description,
          base_price: fieldValues.unit_price,
        });
        break;
      case DataEntityType.CATEGORY:
        await this.categoryRepo.update(internalId, {
          name: fieldValues.name,
          description: fieldValues.description,
        });
        break;
      case DataEntityType.SUPPLIER:
        {
          const supplier = await this.supplierRepo.findOne({ where: { id: internalId } });
          if (!supplier) return;
          if (fieldValues.name !== undefined) supplier.company_name = fieldValues.name;
          if (fieldValues.city !== undefined) supplier.city = fieldValues.city;
          if (fieldValues.state !== undefined) supplier.state = fieldValues.state;
          if (fieldValues.country !== undefined) supplier.country = fieldValues.country;
          supplier.verification_details = {
            ...(supplier.verification_details || {}),
            ...(fieldValues.email !== undefined ? { contact_email: fieldValues.email } : {}),
            ...(fieldValues.phone !== undefined ? { contact_phone: fieldValues.phone } : {}),
            ...(fieldValues.address !== undefined ? { address: fieldValues.address } : {}),
          };
          await this.supplierRepo.save(supplier);
        }
        break;
    }
  }

  private async fetchInternalEntities(
    integration: Integration,
    entityType: DataEntityType,
    filters: Record<string, any> = {},
  ): Promise<any[]> {
    switch (entityType) {
      case DataEntityType.PRODUCT:
        return this.productRepo.find({
          where: { organization_id: integration.organization_id, is_active: true, ...filters },
        });
      case DataEntityType.CATEGORY:
        return this.categoryRepo.find({
          where: { organization_id: integration.organization_id, status: 'active', ...filters },
        });
      case DataEntityType.PURCHASE_ORDER:
        return this.poRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
          relations: ['items'],
        });
      case DataEntityType.INVOICE:
        return this.invoiceRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
        });
      case DataEntityType.INVENTORY:
        return this.inventoryRepo
          .createQueryBuilder('inventory')
          .innerJoin('inventory.warehouse', 'warehouse')
          .where('warehouse.organization_id = :organizationId', { organizationId: integration.organization_id })
          .andWhere('inventory.is_active = :isActive', { isActive: true })
          .getMany();
      case DataEntityType.SHIPMENT:
        return this.shipmentRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
        });
      default:
        return [];
    }
  }

  private logError(
    integration: Integration,
    sync: IntegrationSync,
    entityType: DataEntityType,
    entity: any,
    error: Error,
  ): void {
    const log = this.logRepo.create({
      integration_id: integration.id,
      organization_id: integration.organization_id,
      level: 'error',
      message: `Sync failed for ${entityType}: ${error.message}`,
      details: error.stack,
      context: { entity_type: entityType, entity_preview: JSON.stringify(entity).substring(0, 500) },
      sync_id: sync.id,
      entity_type: entityType,
      entity_id: entity.id || entity.external_id,
    });
    this.logRepo.save(log).catch(() => {});
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async getTemplates(filters?: { type?: IntegrationType; provider?: IntegrationProvider; isPublic?: boolean }): Promise<IntegrationTemplate[]> {
    const qb = this.templateRepo.createQueryBuilder('t');

    if (filters?.type) qb.andWhere('t.type = :type', { type: filters.type });
    if (filters?.provider) qb.andWhere('t.provider = :provider', { provider: filters.provider });
    if (filters?.isPublic !== undefined) qb.andWhere('t.is_public = :isPublic', { isPublic: filters.isPublic });
    qb.andWhere('t.is_active = :active', { active: true });

    return qb.orderBy('t.provider').addOrderBy('t.name').getMany();
  }

  async createTemplate(
    userId: string,
    data: Partial<IntegrationTemplate>,
  ): Promise<IntegrationTemplate> {
    const template = this.templateRepo.create({
      ...data,
      is_public: false,
    });
    return this.templateRepo.save(template);
  }

  // ==================== WEBHOOK MANAGEMENT ====================

  async createWebhook(
    organizationId: string,
    integrationId: string,
    userId: string,
    data: {
      eventType: string;
      targetUrl: string;
      headers?: Record<string, string>;
      filter?: Record<string, any>;
      secret?: string;
    },
  ): Promise<IntegrationWebhook> {
    const integration = await this.integrationRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    const webhook = this.webhookRepo.create({
      integration_id: integrationId,
      organization_id: organizationId,
      event_type: data.eventType,
      target_url: data.targetUrl,
      headers: data.headers,
      secret: data.secret ? { hmac: data.secret } : undefined,
      filter: data.filter,
      status: 'active',
    });

    return this.webhookRepo.save(webhook);
  }

  async getWebhooks(organizationId: string, integrationId?: string): Promise<IntegrationWebhook[]> {
    const qb = this.webhookRepo.createQueryBuilder('w').where('w.organization_id = :orgId', { org_id: organizationId });
    if (integrationId) qb.andWhere('w.integration_id = :integrationId', { integrationId });
    return qb.orderBy('w.created_at', 'DESC').getMany();
  }

  async triggerWebhook(
    organizationId: string,
    integrationId: string,
    eventType: string,
    payload: any,
  ): Promise<void> {
    const webhooks = await this.webhookRepo.find({
      where: { organization_id: organizationId, integration_id: integrationId, event_type: eventType, status: 'active' },
    });

    for (const webhook of webhooks) {
      try {
        const headers = { 'Content-Type': 'application/json', ...webhook.headers };
        if (webhook.secret?.hmac) {
          const crypto = require('crypto');
          const signature = crypto.createHmac('sha256', webhook.secret.hmac).update(JSON.stringify(payload)).digest('hex');
          headers['X-Signature'] = signature;
        }

        await firstValueFrom(this.httpService.post(webhook.target_url, payload, { headers }));
        webhook.last_triggered_at = new Date();
        webhook.consecutive_failures = 0;
        await this.webhookRepo.save(webhook);
      } catch (error) {
        webhook.consecutive_failures++;
        webhook.last_error = error.message;
        if (webhook.consecutive_failures >= 5) webhook.status = 'failed';
        await this.webhookRepo.save(webhook);
      }
    }
  }

  // ==================== SCHEDULED SYNCS ====================

  @Cron('0 */15 * * * *')
  async processScheduledSyncs(): Promise<void> {
    const now = new Date();
    const integrations = await this.integrationRepo.find({
      where: { status: IntegrationStatus.ACTIVE, is_active: true },
    });

    for (const integration of integrations) {
      if (!integration.schedule_config?.enabled) continue;

      const schedule = integration.schedule_config;
      const lastSync = integration.last_sync_at?.getTime() || 0;
      const intervalMs = (schedule.interval_minutes || 60) * 60 * 1000;

      if (now.getTime() - lastSync >= intervalMs) {
        // Trigger sync for all supported entity types
        const adapter = this.providerAdapters.get(integration.provider);
        if (!adapter) continue;

        const supportedEntities = adapter.getSupportedEntities();
        for (const entityType of supportedEntities) {
          const direction = schedule.direction || SyncDirection.BIDIRECTIONAL;
          this.syncQueue.push({
            integrationId: integration.id,
            entityType,
            direction,
            filterCriteria: integration.filters,
            syncOptions: { scheduled: true },
            isManual: false,
            triggeredBy: 'system',
          });
        }
      }
    }

    this.processSyncQueue().catch((err) => {
      this.logger.error(`Scheduled sync processing failed: ${err.message}`);
    });
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied to organization');
    }
  }

  async getIntegrationStats(organizationId: string): Promise<{
    total: number;
    active: number;
    paused: number;
    error: number;
    byType: Record<string, number>;
    byProvider: Record<string, number>;
    totalSyncsToday: number;
    successfulSyncsToday: number;
    failedSyncsToday: number;
  }> {
    const integrations = await this.integrationRepo.find({ where: { organization_id: organizationId } });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const syncsToday = await this.syncRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today) },
    });

    const successfulToday = await this.syncRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today), status: SyncStatus.COMPLETED },
    });

    const failedToday = await this.syncRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today), status: In([SyncStatus.FAILED, SyncStatus.PARTIAL]) },
    });

    return {
      total: integrations.length,
      active: integrations.filter((i) => i.status === IntegrationStatus.ACTIVE).length,
      paused: integrations.filter((i) => i.status === IntegrationStatus.PAUSED).length,
      error: integrations.filter((i) => i.status === IntegrationStatus.ERROR).length,
      byType: integrations.reduce((acc, i) => ({ ...acc, [i.type]: (acc[i.type] || 0) + 1 }), {}),
      byProvider: integrations.reduce((acc, i) => ({ ...acc, [i.provider]: (acc[i.provider] || 0) + 1 }), {}),
      totalSyncsToday: syncsToday,
      successfulSyncsToday: successfulToday,
      failedSyncsToday: failedToday,
    };
  }
}

// ==================== PROVIDER ADAPTERS ====================

abstract class BaseAdapter implements ProviderAdapter {
  constructor(protected httpService: HttpService, protected configService: ConfigService) {}

  abstract authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }>;
  abstract fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]>;
  abstract createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any>;
  abstract updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any>;
  abstract deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void>;
  abstract testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean>;
  abstract getSupportedEntities(): DataEntityType[];
  abstract getSupportedOperations(): Record<string, any>;
}

class SapAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    // SAP OAuth2 authentication
    return { accessToken: 'mock_sap_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'sap_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PRODUCT, DataEntityType.CATEGORY, DataEntityType.SUPPLIER, DataEntityType.PURCHASE_ORDER, DataEntityType.INVOICE];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class OracleAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_oracle_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'oracle_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PRODUCT, DataEntityType.CATEGORY, DataEntityType.CUSTOMER, DataEntityType.SUPPLIER, DataEntityType.PURCHASE_ORDER, DataEntityType.INVOICE];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class NetSuiteAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_netsuite_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'ns_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PRODUCT, DataEntityType.CATEGORY, DataEntityType.CUSTOMER, DataEntityType.SUPPLIER, DataEntityType.SALES_ORDER, DataEntityType.PURCHASE_ORDER, DataEntityType.INVOICE, DataEntityType.INVENTORY];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: true };
  }
}

class MicrosoftDynamicsAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_dynamics_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'dyn_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PRODUCT, DataEntityType.CATEGORY, DataEntityType.CUSTOMER, DataEntityType.SUPPLIER, DataEntityType.SALES_ORDER, DataEntityType.PURCHASE_ORDER, DataEntityType.INVOICE];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class ShopifyAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: credentials.access_token || 'mock_shopify_token', expiresAt: new Date(Date.now() + 86400000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'shop_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PRODUCT, DataEntityType.CATEGORY, DataEntityType.CUSTOMER, DataEntityType.SALES_ORDER, DataEntityType.INVENTORY];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: true };
  }
}

class RazorpayAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_razorpay_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'rzp_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PAYMENT, DataEntityType.INVOICE, DataEntityType.CUSTOMER];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class StripeAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_stripe_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'str_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.PAYMENT, DataEntityType.INVOICE, DataEntityType.CUSTOMER];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class ShiprocketAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_shiprocket_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'sr_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.SHIPMENT];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class DelhiveryAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_delhivery_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'dlv_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.SHIPMENT];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class ClearTaxAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_cleartax_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'ct_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.INVOICE, DataEntityType.TAX_RATE];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class GstnAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_gstn_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'gstn_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.INVOICE, DataEntityType.TAX_RATE];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: false };
  }
}

class SalesforceAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_sf_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'sf_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.CUSTOMER, DataEntityType.LEAD, DataEntityType.OPPORTUNITY, DataEntityType.CONTACT, DataEntityType.ACCOUNT];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: true };
  }
}

class HubSpotAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_hubspot_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'hs_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return [DataEntityType.CUSTOMER, DataEntityType.LEAD, DataEntityType.OPPORTUNITY, DataEntityType.CONTACT];
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: true };
  }
}

class CustomAdapter extends BaseAdapter {
  async authenticate(config: Record<string, any>, credentials: Record<string, any>): Promise<{ accessToken: string; expiresAt: Date }> {
    return { accessToken: 'mock_custom_token', expiresAt: new Date(Date.now() + 3600000) };
  }
  async fetchEntities(entityType: DataEntityType, config: Record<string, any>, filters: Record<string, any>): Promise<any[]> {
    return [];
  }
  async createEntity(entityType: DataEntityType, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: 'custom_' + Math.random().toString(36).substr(2, 9) };
  }
  async updateEntity(entityType: DataEntityType, externalId: string, data: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { id: externalId };
  }
  async deleteEntity(entityType: DataEntityType, externalId: string, config: Record<string, any>): Promise<void> {}
  async testConnection(config: Record<string, any>, credentials: Record<string, any>): Promise<boolean> {
    return true;
  }
  getSupportedEntities(): DataEntityType[] {
    return Object.values(DataEntityType);
  }
  getSupportedOperations(): Record<string, any> {
    return { read: true, write: true, delete: true };
  }
}
