import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In, LessThan, MoreThan, Between, IsNull, Not, Like } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  IntegrationConnector,
  SyncRun,
  IntegrationTemplate,
  IntegrationMapping,
  IntegrationSyncLog,
  IntegrationWebhook,
  ConnectorType,
  ConnectorStatus,
  SyncDirection,
  SyncRunStatus,
  SyncTrigger,
  EntityType,
  SyncConfig,
  FieldMapping,
  ProviderCredentials,
  TransformRule,
  SyncRunSummary,
  ProviderCapabilities,
  RateLimitConfig,
  WebhookEvent,
} from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
// Invoice entity lives in the tax compliance module; read access only.
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Shipment } from '../shipment/entities/shipment.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CrmContact } from '../crm/entities/crm-contact.entity';
import { CrmLead } from '../crm/entities/crm-lead.entity';
import { CrmOpportunity } from '../crm/entities/crm-opportunity.entity';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';
import { ProviderRegistry, IntegrationProvider } from './providers/provider.registry';
import { BaseProviderAdapter } from './providers/base.adapter';

interface SyncJob {
  integrationId: string;
  syncRunId: string;
  entityType: EntityType;
  direction: SyncDirection;
  filterCriteria?: Record<string, any>;
  syncOptions?: Record<string, any>;
  isManual: boolean;
  triggeredBy: string;
  trigger: SyncTrigger;
}

interface EntityProcessor {
  fetchInternal: (integration: IntegrationConnector, entityType: EntityType, filters: Record<string, any>) => Promise<any[]>;
  createInternal: (entityType: EntityType, fieldValues: Record<string, any>, organization_id: string) => Promise<string>;
  updateInternal: (entityType: EntityType, internalId: string, fieldValues: Record<string, any>) => Promise<void>;
  deleteInternal?: (entityType: EntityType, internalId: string) => Promise<void>;
  getIdentifier: (entity: any) => string;
}

@Injectable()
export class IntegrationConnectorsService implements OnModuleInit {
  private readonly logger = new Logger(IntegrationConnectorsService.name);
  private syncQueue: SyncJob[] = [];
  private processingSyncs = new Map<string, boolean>();
  private rateLimitTokens = new Map<string, { tokens: number; lastRefill: number }>();
  private entityProcessors = new Map<EntityType, EntityProcessor>();

  constructor(
    @InjectRepository(IntegrationConnector)
    private readonly connectorRepo: Repository<IntegrationConnector>,
    @InjectRepository(SyncRun)
    private readonly syncRunRepo: Repository<SyncRun>,
    @InjectRepository(IntegrationTemplate)
    private readonly templateRepo: Repository<IntegrationTemplate>,
    @InjectRepository(IntegrationMapping)
    private readonly mappingRepo: Repository<IntegrationMapping>,
    @InjectRepository(IntegrationSyncLog)
    private readonly logRepo: Repository<IntegrationSyncLog>,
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

    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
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
    @InjectRepository(CrmContact)
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmLead)
    private readonly leadRepo: Repository<CrmLead>,
    @InjectRepository(CrmOpportunity)
    private readonly opportunityRepo: Repository<CrmOpportunity>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly providerRegistry: ProviderRegistry,
  ) {
    this.initializeEntityProcessors();
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.loadTemplates();
    } catch (error) {
      this.logger.warn(
        `Skipping initial integration templates load: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private initializeEntityProcessors(): void {
    // Product processor
    this.entityProcessors.set(EntityType.PRODUCT, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.productRepo.find({
          where: { organization_id: integration.organization_id, is_active: true, ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const product = this.productRepo.create({
          organization_id: organizationId,
          name: fieldValues.name,
          description: fieldValues.description,
          sku: fieldValues.sku,
          base_price: fieldValues.unit_price || fieldValues.base_price,
          is_active: true,
          status: 'active',
        });
        const saved = await this.productRepo.save(product);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.productRepo.update(internalId, {
          name: fieldValues.name,
          description: fieldValues.description,
          base_price: fieldValues.unit_price || fieldValues.base_price,
        });
      },
      getIdentifier: (entity) => entity.sku || entity.name,
    });

    // Category processor
    this.entityProcessors.set(EntityType.CATEGORY, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.categoryRepo.find({
          where: { organization_id: integration.organization_id, status: 'active', ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const category = this.categoryRepo.create({
          organization_id: organizationId,
          name: fieldValues.name,
          description: fieldValues.description,
          status: 'active',
        });
        const saved = await this.categoryRepo.save(category);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.categoryRepo.update(internalId, {
          name: fieldValues.name,
          description: fieldValues.description,
        });
      },
      getIdentifier: (entity) => entity.name,
    });

    // Customer processor
    this.entityProcessors.set(EntityType.CUSTOMER, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.contactRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const contact = this.contactRepo.create({
          organization_id: organizationId,
          name: fieldValues.name || [fieldValues.first_name, fieldValues.last_name].filter(Boolean).join(' ') || fieldValues.email || 'Imported contact',
          email: fieldValues.email,
          phone: fieldValues.phone,
          company_name: fieldValues.company_name,
        });
        const saved = await this.contactRepo.save(contact);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.contactRepo.update(internalId, {
          name: fieldValues.name || [fieldValues.first_name, fieldValues.last_name].filter(Boolean).join(' ') || undefined,
          email: fieldValues.email,
          phone: fieldValues.phone,
          company_name: fieldValues.company_name,
        });
      },
      getIdentifier: (entity) => entity.email,
    });

    // Supplier processor
    this.entityProcessors.set(EntityType.SUPPLIER, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.supplierRepo.find({
          where: { org_id: integration.organization_id, ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const supplier = this.supplierRepo.create({
          org_id: organizationId,
          company_name: fieldValues.name || fieldValues.company_name,
          description: fieldValues.description,
          city: fieldValues.city,
          state: fieldValues.state,
          country: fieldValues.country,
        });
        const saved = await this.supplierRepo.save(supplier);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.supplierRepo.update(internalId, {
          company_name: fieldValues.name || fieldValues.company_name,
          description: fieldValues.description,
          city: fieldValues.city,
          state: fieldValues.state,
          country: fieldValues.country,
        });
      },
      getIdentifier: (entity) => entity.company_name,
    });

    // Order processor
    this.entityProcessors.set(EntityType.ORDER, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.poRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
          relations: ['order_items'],
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const po = this.poRepo.create({
          organization_id: organizationId,
          supplier_id: fieldValues.supplier_id,
          expected_delivery_date: fieldValues.expected_delivery_date,
          delivery_date: fieldValues.delivery_date,
          total_amount: fieldValues.total_amount,
          currency: fieldValues.currency || 'INR',
          status: 'draft',
        });
        const saved = await this.poRepo.save(po);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.poRepo.update(internalId, {
          expected_delivery_date: fieldValues.expected_delivery_date,
          total_amount: fieldValues.total_amount,
          status: fieldValues.status,
        });
      },
      getIdentifier: (entity) => entity.po_number || entity.id,
    });

    // Invoice processor
    this.entityProcessors.set(EntityType.INVOICE, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.invoiceRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const invoice = this.invoiceRepo.create({
          organization_id: organizationId,
          invoice_number: fieldValues.invoice_number,
          direction: 'purchase',
          counterparty_name: fieldValues.counterparty_name || fieldValues.supplier_name || fieldValues.supplier_id || 'Imported supplier',
          invoice_date: String(fieldValues.invoice_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
          due_date: fieldValues.due_date ? String(fieldValues.due_date).slice(0, 10) : null,
          currency: fieldValues.currency || 'INR',
          taxable_total: Number(fieldValues.taxable_total ?? fieldValues.total_amount ?? 0),
          cgst_total: Number(fieldValues.cgst_total ?? 0),
          sgst_total: Number(fieldValues.sgst_total ?? 0),
          igst_total: Number(fieldValues.igst_total ?? 0),
          cess_total: Number(fieldValues.cess_total ?? 0),
          grand_total: Number(fieldValues.grand_total ?? fieldValues.total_amount ?? 0),
          status: 'draft',
        });
        const saved = await this.invoiceRepo.save(invoice);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.invoiceRepo.update(internalId, {
          due_date: fieldValues.due_date ? String(fieldValues.due_date).slice(0, 10) : null,
          taxable_total: fieldValues.taxable_total === undefined && fieldValues.total_amount === undefined
            ? undefined : Number(fieldValues.taxable_total ?? fieldValues.total_amount),
          grand_total: fieldValues.grand_total === undefined && fieldValues.total_amount === undefined
            ? undefined : Number(fieldValues.grand_total ?? fieldValues.total_amount),
          status: ['draft', 'issued', 'cancelled'].includes(fieldValues.status) ? fieldValues.status : undefined,
        });
      },
      getIdentifier: (entity) => entity.invoice_number,
    });

    // Inventory processor
    this.entityProcessors.set(EntityType.INVENTORY, {
      fetchInternal: async (integration, entityType, filters) => {
        // Inventory rows hang off a warehouse, not the organization directly.
        const warehouses = await this.warehouseRepo.find({
          where: { organization_id: integration.organization_id },
          select: ['id'],
        });
        const warehouseIds = warehouses.map((w) => w.id);
        if (warehouseIds.length === 0) return [];
        return this.inventoryRepo.find({
          where: [{ warehouse_id: In(warehouseIds), is_active: true }],
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const item = this.inventoryRepo.create({
          product_id: fieldValues.product_id,
          warehouse_id: fieldValues.warehouse_id,
          sku: fieldValues.sku,
          name: fieldValues.name,
          quantity_on_hand: fieldValues.quantity_on_hand || 0,
          quantity_reserved: 0,
          quantity_available: fieldValues.quantity_on_hand || 0,
          is_active: true,
        });
        const saved = await this.inventoryRepo.save(item);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.inventoryRepo.update(internalId, {
          quantity_on_hand: fieldValues.quantity_on_hand,
          quantity_available: fieldValues.quantity_available,
        });
      },
      getIdentifier: (entity) => `${entity.product_id}-${entity.warehouse_id}`,
    });

    // Shipment processor
    this.entityProcessors.set(EntityType.SHIPMENT, {
      fetchInternal: async (integration, entityType, filters) => {
        return this.shipmentRepo.find({
          where: { organization_id: integration.organization_id, ...filters },
          take: 1000,
        });
      },
      createInternal: async (entityType, fieldValues, organizationId) => {
        const shipment = this.shipmentRepo.create({
          organization_id: organizationId,
          po_id: fieldValues.po_id || fieldValues.order_id,
          tracking_number: fieldValues.tracking_number,
          carrier: fieldValues.carrier,
          status: fieldValues.status || 'pending',
          shipped_at: fieldValues.shipped_at || fieldValues.shipped_date,
          estimated_delivery:
            fieldValues.estimated_delivery || fieldValues.expected_delivery_date,
        });
        const saved = await this.shipmentRepo.save(shipment);
        return saved.id;
      },
      updateInternal: async (entityType, internalId, fieldValues) => {
        await this.shipmentRepo.update(internalId, {
          tracking_number: fieldValues.tracking_number,
          carrier: fieldValues.carrier,
          status: fieldValues.status,
          actual_delivery: fieldValues.actual_delivery || fieldValues.delivered_date,
        });
      },
      getIdentifier: (entity) => entity.tracking_number,
    });
  }

  private async loadTemplates(): Promise<void> {
    const defaultTemplates = this.getDefaultTemplates();
    for (const template of defaultTemplates) {
      const existing = await this.templateRepo.findOne({
        where: { connector_type: template.connector_type, provider: template.provider, version: template.version },
      });
      if (!existing) {
        await this.templateRepo.save(template);
      }
    }
  }

  // ==================== CONNECTOR MANAGEMENT ====================

  async listConnectors(organizationId: string, filters?: { type?: ConnectorType; provider?: string; status?: ConnectorStatus }): Promise<IntegrationConnector[]> {
    const qb = this.connectorRepo.createQueryBuilder('c').where('c.organization_id = :orgId', { org_id: organizationId });
    if (filters?.type) qb.andWhere('c.connector_type = :type', { type: filters.type });
    if (filters?.provider) qb.andWhere('c.provider = :provider', { provider: filters.provider });
    if (filters?.status) qb.andWhere('c.status = :status', { status: filters.status });
    return qb.orderBy('c.created_at', 'DESC').getMany();
  }

  async createConnector(
    organizationId: string,
    actorId: string,
    data: {
      name: string;
      connector_type: ConnectorType;
      provider: string;
      description?: string;
      config?: Record<string, any>;
      credentials?: ProviderCredentials;
      field_mapping?: FieldMapping;
      sync_config?: Partial<SyncConfig>;
      transform_rules?: TransformRule[];
      template_id?: string;
      metadata?: Record<string, any>;
    }
  ): Promise<IntegrationConnector> {
    await this.validateOrgAccess(actorId, organizationId);

    // If template provided, merge with template defaults
    if (data.template_id) {
      const template = await this.templateRepo.findOne({ where: { id: data.template_id } });
      if (template) {
        data.config = { ...template.default_config, ...data.config };
        data.field_mapping = { ...template.default_field_mapping, ...data.field_mapping };
        data.transform_rules = [...(template.default_transform_rules || []), ...(data.transform_rules || [])];
        data.sync_config = { ...template.default_sync_config, ...data.sync_config };
      }
    }

    // Encrypt credentials
    let encryptedCredentials: ProviderCredentials = {};
    if (data.credentials) {
      for (const [key, value] of Object.entries(data.credentials)) {
        encryptedCredentials[key] = await this.cryptoService.encrypt(String(value));
      }
    }

    // Set default sync config
    const defaultSyncConfig: SyncConfig = {
      enabled: false,
      direction: SyncDirection.BIDIRECTIONAL,
      entities: [],
      batchSize: 100,
      retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
      conflictResolution: 'source_wins',
      ...data.sync_config,
    };

    const connector = this.connectorRepo.create({
      organization_id: organizationId,
      name: data.name,
      connector_type: data.connector_type,
      provider: data.provider,
      status: ConnectorStatus.DRAFT,
      encrypted_credentials: encryptedCredentials,
      field_mapping: data.field_mapping || {},
      sync_config: defaultSyncConfig,
      transform_rules: data.transform_rules || [],
      metadata: data.metadata || {},
      created_by: actorId,
      updated_by: actorId,
    });

    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration_connector_created',
      resource_type: 'integration_connector',
      resource_id: saved.id,
      metadata: { name: data.name, type: data.connector_type, provider: data.provider },
    });

    return saved;
  }

  async getConnector(id: string, organization_id: string): Promise<IntegrationConnector> {
    const connector = await this.connectorRepo.findOne({
      where: { id, organization_id: organization_id },
      relations: [],
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    // Mask credentials for display
    if (connector.encrypted_credentials) {
      const masked: ProviderCredentials = {};
      for (const [key, value] of Object.entries(connector.encrypted_credentials)) {
        if (value !== '***MASKED***') {
          masked[key] = '***MASKED***';
        }
      }
      connector.encrypted_credentials = masked;
    }

    return connector;
  }

  async updateConnector(
    id: string,
    organization_id: string,
    actorId: string,
    data: Partial<IntegrationConnector> & { credentials?: ProviderCredentials }
  ): Promise<IntegrationConnector> {
    const connector = await this.connectorRepo.findOne({
      where: { id, organization_id: organization_id },
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    // Handle credentials encryption
    if (data.credentials) {
      const encrypted: ProviderCredentials = {};
      for (const [key, value] of Object.entries(data.credentials)) {
        encrypted[key] = await this.cryptoService.encrypt(String(value));
      }
      data.credentials = encrypted;
    }

    Object.assign(connector, data);
    connector.updated_by = actorId;
    connector.updated_at = new Date();

    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organization_id: organization_id,
      actor_user_id: actorId,
      action: 'integration_connector_updated',
      resource_type: 'integration_connector',
      resource_id: id,
      metadata: data,
    });

    return saved;
  }

  async deleteConnector(id: string, organization_id: string): Promise<void> {
    const connector = await this.getConnector(id, organization_id);
    await this.connectorRepo.remove(connector);
  }

  async testConnection(organizationId: string, integrationId: string): Promise<{ success: boolean; message: string }> {
    const connector = await this.getConnector(integrationId, organizationId);

    // Decrypt credentials for testing
    const decryptedCredentials: ProviderCredentials = {};
    if (connector.encrypted_credentials) {
      for (const [key, value] of Object.entries(connector.encrypted_credentials)) {
        if (value !== '***MASKED***') {
          decryptedCredentials[key] = await this.cryptoService.decrypt(value);
        }
      }
    }

    return this.providerRegistry.testProviderConnection(
      connector.provider as IntegrationProvider,
      connector.config,
      decryptedCredentials
    );
  }

  async activateConnector(organizationId: string, integrationId: string, actorId: string): Promise<IntegrationConnector> {
    const connector = await this.connectorRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    // Test connection first
    const test = await this.testConnection(organizationId, integrationId);
    if (!test.success) {
      throw new BadRequestException(`Cannot activate: ${test.message}`);
    }

    connector.status = ConnectorStatus.ACTIVE;
    connector.updated_by = actorId;

    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration_connector_activated',
      resource_type: 'integration_connector',
      resource_id: integrationId,
    });

    this.eventEmitter.emit('integration.connector.activated', { connector: saved, organizationId });

    // Schedule sync if configured
    if (connector.sync_config.enabled) {
      this.scheduleConnectorSync(connector);
    }

    return saved;
  }

  async pauseConnector(organizationId: string, integrationId: string, actorId: string): Promise<IntegrationConnector> {
    const connector = await this.connectorRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    connector.status = ConnectorStatus.PAUSED;
    connector.updated_by = actorId;

    const saved = await this.connectorRepo.save(connector);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration_connector_paused',
      resource_type: 'integration_connector',
      resource_id: integrationId,
    });

    // Cancel scheduled sync
    this.cancelScheduledSync(integrationId);

    return saved;
  }

  // ==================== SYNC MANAGEMENT ====================

  async triggerSync(
    organizationId: string,
    integrationId: string,
    actorId: string,
    data: {
      entity_types: EntityType[];
      direction?: SyncDirection;
      filter_criteria?: Record<string, any>;
      sync_options?: Record<string, any>;
      trigger?: SyncTrigger;
    }
  ): Promise<SyncRun> {
    const connector = await this.connectorRepo.findOne({
      where: { id: integrationId, organization_id: organizationId },
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    if (connector.status !== ConnectorStatus.ACTIVE) {
      throw new BadRequestException('Connector must be active to sync');
    }

    const adapter = this.providerRegistry.getAdapter(connector.provider as IntegrationProvider);
    if (!adapter) {
      throw new BadRequestException(`No adapter for provider ${connector.provider}`);
    }

    const direction = data.direction || connector.sync_config.direction;
    const requestedEntities = Array.isArray(data.entity_types) ? data.entity_types : [];
    const entities = requestedEntities.length > 0 ? requestedEntities : connector.sync_config.entities;
    if (entities.length === 0) throw new BadRequestException('Select at least one entity to sync');

    // Validate entities are supported
    for (const entityType of entities) {
      if (!adapter.getSupportedEntities().includes(entityType)) {
        throw new BadRequestException(`Entity type ${entityType} not supported by ${connector.provider}`);
      }
    }

    // Check rate limits
    await this.checkRateLimit(connector.id, entities.length);

    const sync = this.syncRunRepo.create({
      connector_id: integrationId,
      organization_id: organizationId,
      entities,
      status: SyncRunStatus.PENDING,
      triggered_by: actorId,
      trigger: data.trigger || SyncTrigger.MANUAL,
      summary: { totalRecords: 0, created: 0, updated: 0, deleted: 0, skipped: 0, errors: 0, durationMs: 0, entities: {} },
      error_details: [],
    });

    const saved = await this.syncRunRepo.save(sync);

    // Queue for processing
    for (const entityType of entities) {
      this.syncQueue.push({
        integrationId,
        syncRunId: saved.id,
        entityType,
        direction,
        filterCriteria: data.filter_criteria,
        syncOptions: data.sync_options,
        isManual: true,
        triggeredBy: actorId,
        trigger: data.trigger || SyncTrigger.MANUAL,
      });
    }

    this.processSyncQueue().catch((err) => {
      this.logger.error(`Sync queue processing failed: ${err.message}`);
    });

    return saved;
  }

  async getSyncs(
    organizationId: string,
    filters?: {
      connectorId?: string;
      entityType?: EntityType;
      status?: SyncRunStatus;
      trigger?: SyncTrigger;
      fromDate?: Date;
      toDate?: Date;
      limit?: number;
      offset?: number;
    }
  ): Promise<{ data: SyncRun[]; total: number }> {
    const qb = this.syncRunRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (filters?.connectorId) qb.andWhere('s.connector_id = :connectorId', { connectorId: filters.connectorId });
    if (filters?.entityType) qb.andWhere('s.entities LIKE :entityType', { entityType: `%${filters.entityType}%` });
    if (filters?.status) qb.andWhere('s.status = :status', { status: filters.status });
    if (filters?.trigger) qb.andWhere('s.trigger = :trigger', { trigger: filters.trigger });
    if (filters?.fromDate) qb.andWhere('s.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('s.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('s.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  async getSyncById(organizationId: string, syncId: string): Promise<SyncRun> {
    const sync = await this.syncRunRepo.findOne({
      where: { id: syncId, organization_id: organizationId },
    });

    if (!sync) {
      throw new NotFoundException('Sync run not found');
    }

    return sync;
  }

  async cancelSync(organizationId: string, syncId: string, actorId: string): Promise<SyncRun> {
    const sync = await this.getSyncById(organizationId, syncId);

    if (sync.status !== SyncRunStatus.PENDING && sync.status !== SyncRunStatus.RUNNING) {
      throw new BadRequestException('Only pending or running syncs can be cancelled');
    }

    sync.status = SyncRunStatus.CANCELLED;
    sync.completed_at = new Date();
    if (sync.started_at) {
      sync.summary = { ...sync.summary, durationMs: Date.now() - sync.started_at.getTime() };
    }

    await this.syncRunRepo.save(sync);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration_sync_cancelled',
      resource_type: 'integration_sync',
      resource_id: syncId,
    });

    return sync;
  }

  // ==================== SYNC EXECUTION ====================

  private async processSyncQueue(): Promise<void> {
    while (this.syncQueue.length > 0) {
      const job = this.syncQueue.shift()!;
      const syncKey = `${job.integrationId}-${job.entityType}-${job.direction}`;

      if (this.processingSyncs.get(syncKey)) {
        // Re-queue for later
        this.syncQueue.push(job);
        await this.sleep(5000);
        continue;
      }

      this.processingSyncs.set(syncKey, true);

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
    const connector = await this.connectorRepo.findOne({ where: { id: job.integrationId } });
    if (!connector) return;

    const adapter = this.providerRegistry.getAdapter(connector.provider as IntegrationProvider);
    if (!adapter) {
      throw new Error(`No adapter for provider ${connector.provider}`);
    }

    // Find the sync record
    const sync = await this.syncRunRepo.findOne({
      where: { id: job.syncRunId, connector_id: job.integrationId },
    });

    if (!sync) return;

    sync.status = SyncRunStatus.RUNNING;
    sync.started_at = sync.started_at || new Date();
    await this.syncRunRepo.save(sync);

    // Decrypt credentials
    const decryptedCredentials: ProviderCredentials = {};
    if (connector.encrypted_credentials) {
      for (const [key, value] of Object.entries(connector.encrypted_credentials)) {
        if (value !== '***MASKED***') {
          decryptedCredentials[key] = await this.cryptoService.decrypt(value);
        }
      }
    }

    const previousSummary = sync.summary || {} as SyncRunSummary;
    const summary: SyncRunSummary = {
      totalRecords: previousSummary.totalRecords || 0,
      created: previousSummary.created || 0,
      updated: previousSummary.updated || 0,
      deleted: previousSummary.deleted || 0,
      skipped: previousSummary.skipped || 0,
      errors: previousSummary.errors || 0,
      durationMs: previousSummary.durationMs || 0,
      entities: { ...(previousSummary.entities || {}) },
    };

    const errorDetails: Array<{ entity: EntityType; recordId: string; error: string }> = [];

    try {
      // Authenticate
      await adapter.authenticate(connector.config, decryptedCredentials);

      let entities: any[] = [];

      if (job.direction === SyncDirection.INBOUND || job.direction === SyncDirection.BIDIRECTIONAL) {
        // Fetch from external system
        entities = await this.fetchAllEntities(adapter, job.entityType, connector.config, decryptedCredentials, job.filterCriteria);

        summary.totalRecords += entities.length;
        summary.entities[job.entityType] ??= { processed: 0, succeeded: 0, failed: 0 };

        // Process each entity
        for (const entity of entities) {
          try {
            await this.processInboundEntity(connector, adapter, job.entityType, entity, connector.field_mapping, connector.transform_rules);
            summary.entities[job.entityType].succeeded++;
            summary.created++;
          } catch (error) {
            summary.entities[job.entityType].failed++;
            summary.errors++;
            errorDetails.push({ entity: job.entityType, recordId: this.extractEntityId(entity, job.entityType), error: error.message });
            this.logError(connector, sync, job.entityType, entity, error);
          }
          summary.entities[job.entityType].processed++;
        }
      }

      if (job.direction === SyncDirection.OUTBOUND || job.direction === SyncDirection.BIDIRECTIONAL) {
        // Push to external system
        const internalEntities = await this.fetchInternalEntities(connector, job.entityType, job.filterCriteria);
        summary.totalRecords += internalEntities.length;

        if (!summary.entities[job.entityType]) {
          summary.entities[job.entityType] = { processed: 0, succeeded: 0, failed: 0 };
        }

        for (const entity of internalEntities) {
          try {
            await this.processOutboundEntity(connector, adapter, job.entityType, entity, connector.field_mapping, connector.transform_rules);
            summary.entities[job.entityType].succeeded++;
            summary.updated++;
          } catch (error) {
            summary.entities[job.entityType].failed++;
            summary.errors++;
            errorDetails.push({ entity: job.entityType, recordId: entity.id, error: error.message });
            this.logError(connector, sync, job.entityType, entity, error);
          }
          summary.entities[job.entityType].processed++;
        }
      }

      const processedEntityCount = Object.keys(summary.entities).length;
      const allEntitiesProcessed = processedEntityCount >= sync.entities.length;
      sync.status = allEntitiesProcessed
        ? summary.errors === 0 ? SyncRunStatus.COMPLETED : SyncRunStatus.PARTIAL
        : SyncRunStatus.RUNNING;
      sync.completed_at = allEntitiesProcessed ? new Date() : null;
      summary.durationMs = sync.completed_at
        ? sync.completed_at.getTime() - sync.started_at!.getTime()
        : sync.started_at ? Date.now() - sync.started_at.getTime() : 0;
      sync.records_processed = summary.totalRecords;
      sync.records_succeeded = summary.created + summary.updated;
      sync.records_failed = summary.errors;
      sync.records_created = summary.created;
      sync.records_updated = summary.updated;
      sync.summary = summary;
      sync.error_details = errorDetails;

      // Update connector last sync time
      connector.last_synced_at = new Date();
      if (sync.status === SyncRunStatus.COMPLETED) {
        connector.last_successful_sync_at = new Date();
        connector.consecutive_failures = 0;
      } else {
        connector.consecutive_failures++;
        connector.last_error = `Sync completed with ${summary.errors} failures`;
      }
      await this.connectorRepo.save(connector);

    } catch (error) {
      sync.status = SyncRunStatus.FAILED;
      sync.error_message = error.message;
      sync.completed_at = new Date();
      sync.summary = { ...sync.summary, durationMs: sync.completed_at.getTime() - sync.started_at!.getTime() };
      sync.error_details = errorDetails;

      connector.consecutive_failures++;
      connector.last_error = error.message;
      await this.connectorRepo.save(connector);
    }

    await this.syncRunRepo.save(sync);

    this.eventEmitter.emit('integration.sync.completed', { sync, connector, organization_id: connector.organization_id });
  }

  private async fetchAllEntities(
    adapter: BaseProviderAdapter,
    entityType: EntityType,
    config: Record<string, any>,
    credentials: ProviderCredentials,
    filters: Record<string, any>
  ): Promise<any[]> {
    const allEntities: any[] = [];
    let cursor: string | undefined;
    let hasMore = true;
    const maxPages = 100; // Safety limit

    for (let page = 0; page < maxPages && hasMore; page++) {
      const result = await adapter.fetchEntities(entityType, config, credentials, filters, {
        cursor,
        limit: adapter.getMaxBatchSize(),
      });

      allEntities.push(...result.data);
      cursor = result.nextCursor;
      hasMore = result.hasMore && !!cursor;

      if (!hasMore) break;

      // Rate limiting
      await this.sleep(100);
    }

    return allEntities;
  }

  private async processInboundEntity(
    connector: IntegrationConnector,
    adapter: BaseProviderAdapter,
    entityType: EntityType,
    externalEntity: any,
    fieldMapping: FieldMapping,
    transformRules: TransformRule[]
  ): Promise<void> {
    const mapping = fieldMapping[entityType];
    if (!mapping) throw new Error(`No field mapping for ${entityType}`);

    const externalId = this.extractExternalId(externalEntity, mapping);
    if (!externalId) throw new Error('External ID not found');

    // Check existing mapping
    let existingMapping = await this.mappingRepo.findOne({
      where: { connector_id: connector.id, entity_type: entityType, external_id: externalId },
    });

    // Apply field mapping
    let fieldValues = this.applyFieldMapping(externalEntity, mapping);

    // Apply transform rules
    fieldValues = this.applyTransformRules(fieldValues, transformRules, entityType);

    const checksum = this.calculateChecksum(fieldValues);

    if (existingMapping) {
      // Check for conflicts
      if (existingMapping.checksum !== checksum && existingMapping.sync_status !== 'conflict') {
        const conflictResolution = connector.sync_config.conflictResolution || 'source_wins';
        if (conflictResolution === 'manual') {
          existingMapping.sync_status = 'conflict';
          existingMapping.field_values = { ...existingMapping.field_values, ...fieldValues };
          await this.mappingRepo.save(existingMapping);
          throw new Error(`Conflict detected for ${entityType} ${externalId}`);
        } else if (conflictResolution === 'destination_wins') {
          // Keep existing, don't update
          return;
        }
        // source_wins or merge - proceed with update
      }

      // Update existing
      existingMapping.field_values = fieldValues;
      existingMapping.last_synced_at = new Date();
      existingMapping.sync_status = 'synced';
      existingMapping.version += 1;
      existingMapping.checksum = checksum;
      await this.mappingRepo.save(existingMapping);

      // Update internal entity
      await this.updateInternalEntity(entityType, existingMapping.internal_id, fieldValues);
    } else {
      // Create new internal entity
      const internalId = await this.createInternalEntity(entityType, fieldValues, connector.organization_id);

      const newMapping = this.mappingRepo.create({
        connector_id: connector.id,
        organization_id: connector.organization_id,
        entity_type: entityType,
        external_id: externalId,
        internal_id: internalId,
        field_values: fieldValues,
        last_synced_at: new Date(),
        sync_status: 'synced',
        version: 1,
        checksum,
      });
      await this.mappingRepo.save(newMapping);
    }
  }

  private async processOutboundEntity(
    connector: IntegrationConnector,
    adapter: BaseProviderAdapter,
    entityType: EntityType,
    internalEntity: any,
    fieldMapping: FieldMapping,
    transformRules: TransformRule[]
  ): Promise<void> {
    const mapping = fieldMapping[entityType];
    if (!mapping) throw new Error(`No field mapping for ${entityType}`);

    // Check existing mapping
    let existingMapping = await this.mappingRepo.findOne({
      where: { connector_id: connector.id, entity_type: entityType, internal_id: internalEntity.id },
    });

    // Apply reverse field mapping
    let fieldValues = this.mapInternalToExternal(internalEntity, mapping);

    // Apply transform rules
    fieldValues = this.applyTransformRules(fieldValues, transformRules, entityType);

    if (existingMapping && existingMapping.external_id) {
      // Update external entity
      await adapter.updateEntity(entityType, existingMapping.external_id, fieldValues, connector.config, {});
      existingMapping.last_synced_at = new Date();
      existingMapping.sync_status = 'synced';
      existingMapping.version += 1;
      existingMapping.checksum = this.calculateChecksum(fieldValues);
      await this.mappingRepo.save(existingMapping);
    } else {
      // Create new external entity
      const externalResult = await adapter.createEntity(entityType, fieldValues, connector.config, {});
      const externalId = externalResult.externalId || externalResult.id || this.extractExternalId(externalResult, mapping);

      if (existingMapping) {
        existingMapping.external_id = externalId;
        existingMapping.last_synced_at = new Date();
        existingMapping.sync_status = 'synced';
        existingMapping.version += 1;
        existingMapping.checksum = this.calculateChecksum(fieldValues);
        await this.mappingRepo.save(existingMapping);
      } else {
        const newMapping = this.mappingRepo.create({
          connector_id: connector.id,
          organization_id: connector.organization_id,
          entity_type: entityType,
          external_id: externalId,
          internal_id: internalEntity.id,
          field_values: fieldValues,
          last_synced_at: new Date(),
          sync_status: 'synced',
          version: 1,
          checksum: this.calculateChecksum(fieldValues),
        });
        await this.mappingRepo.save(newMapping);
      }
    }
  }

  // ==================== ENTITY OPERATIONS ====================

  private async createInternalEntity(entityType: EntityType, fieldValues: Record<string, any>, organization_id: string): Promise<string> {
    const processor = this.entityProcessors.get(entityType);
    if (!processor) {
      throw new Error(`No processor for entity type: ${entityType}`);
    }
    return processor.createInternal(entityType, fieldValues, organization_id);
  }

  private async updateInternalEntity(entityType: EntityType, internalId: string, fieldValues: Record<string, any>): Promise<void> {
    const processor = this.entityProcessors.get(entityType);
    if (!processor) {
      throw new Error(`No processor for entity type: ${entityType}`);
    }
    return processor.updateInternal(entityType, internalId, fieldValues);
  }

  private async fetchInternalEntities(
    connector: IntegrationConnector,
    entityType: EntityType,
    filters: Record<string, any> = {}
  ): Promise<any[]> {
    const processor = this.entityProcessors.get(entityType);
    if (!processor) {
      return [];
    }
    return processor.fetchInternal(connector, entityType, filters);
  }

  // ==================== FIELD MAPPING & TRANSFORMS ====================

  private applyFieldMapping(externalEntity: any, mapping: Record<string, string | any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [internalField, mappingRule] of Object.entries(mapping)) {
      if (typeof mappingRule === 'string') {
        result[internalField] = this.extractField(externalEntity, mappingRule);
      } else if (mappingRule && typeof mappingRule === 'object') {
        const value = this.extractField(externalEntity, mappingRule.path);
        if (value !== undefined && value !== null) {
          result[internalField] = this.applyTransform(value, mappingRule);
        } else if (mappingRule.defaultValue !== undefined) {
          result[internalField] = mappingRule.defaultValue;
        }
      }
    }
    return result;
  }

  private mapInternalToExternal(internalEntity: any, mapping: Record<string, string | any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [internalField, mappingRule] of Object.entries(mapping)) {
      if (typeof mappingRule === 'string') {
        result[mappingRule] = internalEntity[internalField];
      } else if (mappingRule && typeof mappingRule === 'object') {
        result[mappingRule.path] = internalEntity[internalField];
      }
    }
    return result;
  }

  private applyTransformRules(
    fieldValues: Record<string, any>,
    transformRules: TransformRule[],
    entityType: EntityType
  ): Record<string, any> {
    const entityRules = transformRules.filter(r => r.entityType === entityType);
    const result = { ...fieldValues };

    for (const rule of entityRules) {
      try {
        switch (rule.rule) {
          case 'map':
            if (rule.config.sourceField && result[rule.config.sourceField] !== undefined) {
              result[rule.field] = result[rule.config.sourceField];
            }
            break;
          case 'calculate':
            if (rule.config.formula) {
              // Simple formula evaluation (in production, use a safe expression evaluator)
              result[rule.field] = this.evaluateFormula(rule.config.formula, result);
            }
            break;
          case 'lookup':
            if (rule.config.lookupTable && rule.config.keyField && result[rule.config.keyField]) {
              // Would lookup from external table
            }
            break;
          case 'concat':
            if (rule.config.fields) {
              result[rule.field] = rule.config.fields.map((f: string) => result[f]).filter(Boolean).join(rule.config.separator || ' ');
            }
            break;
          case 'split':
            if (rule.config.sourceField && rule.config.delimiter) {
              const parts = result[rule.config.sourceField]?.split(rule.config.delimiter) || [];
              if (rule.config.index !== undefined) {
                result[rule.field] = parts[rule.config.index];
              }
            }
            break;
          case 'conditional':
            if (rule.config.condition && rule.config.trueValue !== undefined) {
              // Simple condition evaluation
              result[rule.field] = this.evaluateCondition(rule.config.condition, result) ? rule.config.trueValue : rule.config.falseValue;
            }
            break;
          case 'custom':
            if (rule.config.customFunction) {
              try {
                result[rule.field] = new Function('data', `return ${rule.config.customFunction}`)(result);
              } catch (e) {
                this.logger.warn(`Custom transform failed for ${rule.field}: ${e.message}`);
              }
            }
            break;
        }
      } catch (error) {
        this.logger.warn(`Transform rule ${rule.rule} failed for ${rule.field}: ${error.message}`);
      }
    }

    return result;
  }

  private evaluateFormula(formula: string, data: Record<string, any>): any {
    // Simple formula evaluator - in production use a proper expression evaluator
    try {
      const safeFormula = formula.replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (match) => {
        return data[match] !== undefined ? String(data[match]) : match;
      });
      return new Function('return ' + safeFormula)();
    } catch {
      return formula;
    }
  }

  private evaluateCondition(condition: string, data: Record<string, any>): boolean {
    try {
      const safeCondition = condition.replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (match) => {
        return data[match] !== undefined ? JSON.stringify(data[match]) : match;
      });
      return new Function('return ' + safeCondition)();
    } catch {
      return false;
    }
  }

  private applyTransform(value: any, rule: { transform?: string; customTransform?: string }): any {
    if (!rule.transform) return value;

    switch (rule.transform) {
      case 'uppercase':
        return String(value).toUpperCase();
      case 'lowercase':
        return String(value).toLowerCase();
      case 'trim':
        return String(value).trim();
      case 'date_iso':
        return new Date(value).toISOString();
      case 'date_unix':
        return Math.floor(new Date(value).getTime() / 1000);
      case 'number':
        return Number(value);
      case 'boolean':
        return Boolean(value);
      case 'json':
        return typeof value === 'string' ? JSON.parse(value) : value;
      case 'custom':
        if (rule.customTransform) {
          try {
            return new Function('value', `return ${rule.customTransform}`)(value);
          } catch {
            return value;
          }
        }
        return value;
      default:
        return value;
    }
  }

  private extractField(obj: any, path: string): any {
    if (!obj) return undefined;
    return path.split('.').reduce((current, key) => {
      if (current === null || current === undefined) return undefined;
      const arrayMatch = key.match(/^(.+)\[(\d+)\]$/);
      if (arrayMatch) {
        const arr = current[arrayMatch[1]];
        if (Array.isArray(arr)) return arr[parseInt(arrayMatch[2])];
        return undefined;
      }
      return current[key];
    }, obj);
  }

  private extractExternalId(entity: any, mapping: Record<string, string | any>): string | null {
    const externalIdMapping = mapping.external_id || 'id';
    if (typeof externalIdMapping === 'string') {
      return this.extractField(entity, externalIdMapping)?.toString() || null;
    } else if (externalIdMapping && typeof externalIdMapping === 'object') {
      return this.extractField(entity, externalIdMapping.path)?.toString() || null;
    }
    return null;
  }

  private extractEntityId(entity: any, entityType: EntityType): string {
    const processor = this.entityProcessors.get(entityType);
    if (processor) {
      return processor.getIdentifier(entity);
    }
    return entity.id || entity.external_id || 'unknown';
  }

  private calculateChecksum(data: Record<string, any>): string {
    const sorted = Object.keys(data)
      .sort()
      .reduce((acc, key) => {
        acc[key] = data[key];
        return acc;
      }, {} as Record<string, any>);
    return crypto.createHash('sha256').update(JSON.stringify(sorted)).digest('hex');
  }

  // ==================== RATE LIMITING ====================

  private async checkRateLimit(connectorId: string, estimatedRequests: number): Promise<void> {
    const connector = await this.connectorRepo.findOne({ where: { id: connectorId } });
    if (!connector) return;

    const adapter = this.providerRegistry.getAdapter(connector.provider as IntegrationProvider);
    if (!adapter) return;

    const rateLimits = adapter.getRateLimits();
    const key = `${connectorId}:${Math.floor(Date.now() / 1000)}`; // Per second bucket

    let bucket = this.rateLimitTokens.get(key);
    const now = Date.now();

    if (!bucket || now - bucket.lastRefill > 1000) {
      bucket = { tokens: rateLimits.requestsPerSecond, lastRefill: now };
      this.rateLimitTokens.set(key, bucket);
    }

    if (bucket.tokens < estimatedRequests) {
      // Wait for token refill
      const waitTime = 1000 - (now - bucket.lastRefill);
      await this.sleep(waitTime);
      bucket.tokens = rateLimits.requestsPerSecond;
      bucket.lastRefill = Date.now();
    }

    bucket.tokens -= estimatedRequests;
  }

  // ==================== SCHEDULED SYNCS ====================

  private scheduleConnectorSync(connector: IntegrationConnector): void {
    const jobName = `sync-${connector.id}`;
    try {
      this.schedulerRegistry.deleteCronJob(jobName);
    } catch {
      // Job doesn't exist
    }

    const schedule = connector.sync_config.schedule;
    if (!connector.sync_config.enabled || !schedule) return;

    let cronExpression: string;
    if (schedule.cron) {
      cronExpression = schedule.cron;
    } else if (schedule.intervalMinutes) {
      cronExpression = `*/${schedule.intervalMinutes} * * * *`;
    } else {
      cronExpression = '0 */15 * * * *'; // Default every 15 minutes
    }

    this.schedulerRegistry.addCronJob(jobName, new (require('cron').CronJob)(cronExpression, async () => {
      await this.runScheduledSync(connector.id);
    }));

    this.schedulerRegistry.getCronJob(jobName).start();
  }

  private cancelScheduledSync(connectorId: string): void {
    const jobName = `sync-${connectorId}`;
    try {
      this.schedulerRegistry.deleteCronJob(jobName);
    } catch {
      // Job doesn't exist
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runScheduledSyncs(): Promise<void> {
    const connectors = await this.connectorRepo.find({
      where: { status: ConnectorStatus.ACTIVE },
    });

    for (const connector of connectors) {
      if (!connector.sync_config.enabled || !connector.sync_config.schedule) continue;

      const schedule = connector.sync_config.schedule;
      const lastSync = connector.last_synced_at?.getTime() || 0;
      const intervalMs = (schedule.intervalMinutes || 60) * 60 * 1000;

      if (Date.now() - lastSync >= intervalMs) {
        await this.runScheduledSync(connector.id);
      }
    }
  }

  private async runScheduledSync(connectorId: string): Promise<void> {
    const connector = await this.connectorRepo.findOne({ where: { id: connectorId } });
    if (!connector || connector.status !== ConnectorStatus.ACTIVE) return;

    const adapter = this.providerRegistry.getAdapter(connector.provider as IntegrationProvider);
    if (!adapter) return;

    const entities = connector.sync_config.entities;
    const direction = connector.sync_config.direction;

    for (const entityType of entities) {
      if (!adapter.getSupportedEntities().includes(entityType)) continue;

      const sync = await this.syncRunRepo.save(this.syncRunRepo.create({
        connector_id: connectorId,
        organization_id: connector.organization_id,
        entities: [entityType],
        status: SyncRunStatus.PENDING,
        trigger: SyncTrigger.SCHEDULED,
        triggered_by: connector.created_by,
        summary: { totalRecords: 0, created: 0, updated: 0, deleted: 0, skipped: 0, errors: 0, durationMs: 0, entities: {} },
        error_details: [],
      }));
      this.syncQueue.push({
        integrationId: connectorId,
        syncRunId: sync.id,
        entityType,
        direction,
        filterCriteria: connector.sync_config.filters,
        syncOptions: { scheduled: true },
        isManual: false,
        triggeredBy: 'system',
        trigger: SyncTrigger.SCHEDULED,
      });
    }

    this.processSyncQueue().catch((err) => {
      this.logger.error(`Scheduled sync processing failed: ${err.message}`);
    });
  }

  // ==================== WEBHOOK MANAGEMENT ====================

  async createWebhook(
    organizationId: string,
    connectorId: string,
    actorId: string,
    data: {
      event_type: string;
      entity_type: EntityType;
      target_url: string;
      headers?: Record<string, string>;
      filter?: Record<string, any>;
      secret?: string;
    }
  ): Promise<IntegrationWebhook> {
    const connector = await this.connectorRepo.findOne({
      where: { id: connectorId, organization_id: organizationId },
    });

    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    const webhook = this.webhookRepo.create({
      connector_id: connectorId,
      organization_id: organizationId,
      event_type: data.event_type,
      entity_type: data.entity_type,
      target_url: data.target_url,
      headers: data.headers || {},
      secret: data.secret ? { hmac: data.secret } : undefined,
      filter: data.filter || {},
      status: 'active',
      created_by: actorId,
    });

    return this.webhookRepo.save(webhook);
  }

  async getWebhooks(organizationId: string, connectorId?: string): Promise<IntegrationWebhook[]> {
    const qb = this.webhookRepo.createQueryBuilder('w').where('w.organization_id = :orgId', { org_id: organizationId });
    if (connectorId) qb.andWhere('w.connector_id = :connectorId', { connectorId });
    return qb.orderBy('w.created_at', 'DESC').getMany();
  }

  async updateWebhook(
    organizationId: string,
    webhookId: string,
    actorId: string,
    data: Partial<Pick<IntegrationWebhook, 'event_type' | 'entity_type' | 'target_url' | 'headers' | 'filter' | 'status'>> & {
      secret?: string | null;
    }
  ): Promise<IntegrationWebhook> {
    const webhook = await this.webhookRepo.findOne({
      where: { id: webhookId, organization_id: organizationId },
    });

    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    const { secret, ...fields } = data;
    Object.assign(webhook, fields);
    if (secret !== undefined) {
      webhook.secret = secret ? { hmac: secret } : null;
    }
    return this.webhookRepo.save(webhook);
  }

  async deleteWebhook(organizationId: string, webhookId: string): Promise<void> {
    const webhook = await this.webhookRepo.findOne({
      where: { id: webhookId, organization_id: organizationId },
    });

    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    await this.webhookRepo.remove(webhook);
  }

  async handleIncomingWebhook(
    connectorId: string,
    payload: any,
    headers: Record<string, string>
  ): Promise<{ processed: boolean; event?: WebhookEvent }> {
    const connector = await this.connectorRepo.findOne({ where: { id: connectorId } });
    if (!connector) {
      throw new NotFoundException('Connector not found');
    }

    const adapter = this.providerRegistry.getAdapter(connector.provider as IntegrationProvider);
    if (!adapter) {
      throw new BadRequestException(`No adapter for provider ${connector.provider}`);
    }

    // Validate webhook
    const secret = connector.sync_config.webhookConfig?.secret;
    if (secret) {
      try {
        const event = adapter.validateWebhook(payload, headers, secret);
        if (!event) {
          throw new BadRequestException('Invalid webhook payload');
        }

        // Process webhook event
        await this.processWebhookEvent(connector, event);

        return { processed: true, event };
      } catch (error) {
        this.logger.error(`Webhook validation failed: ${error.message}`);
        throw new BadRequestException('Webhook validation failed');
      }
    }

    return { processed: false };
  }

  private async processWebhookEvent(connector: IntegrationConnector, event: WebhookEvent): Promise<void> {
    // Queue sync for the specific entity
    const sync = await this.syncRunRepo.save(this.syncRunRepo.create({
      connector_id: connector.id,
      organization_id: connector.organization_id,
      entities: [event.entityType],
      status: SyncRunStatus.PENDING,
      trigger: SyncTrigger.WEBHOOK,
      triggered_by: connector.created_by,
      summary: { totalRecords: 0, created: 0, updated: 0, deleted: 0, skipped: 0, errors: 0, durationMs: 0, entities: {} },
      error_details: [],
    }));
    this.syncQueue.push({
      integrationId: connector.id,
      syncRunId: sync.id,
      entityType: event.entityType,
      direction: SyncDirection.INBOUND,
      filterCriteria: { id: event.entityId },
      syncOptions: { webhook: true, eventId: event.entityId },
      isManual: false,
      triggeredBy: 'webhook',
      trigger: SyncTrigger.WEBHOOK,
    });

    this.processSyncQueue().catch((err) => {
      this.logger.error(`Webhook sync processing failed: ${err.message}`);
    });
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async getTemplates(filters?: { type?: ConnectorType; provider?: string; isActive?: boolean }): Promise<IntegrationTemplate[]> {
    const qb = this.templateRepo.createQueryBuilder('t');
    if (filters?.type) qb.andWhere('t.connector_type = :type', { type: filters.type });
    if (filters?.provider) qb.andWhere('t.provider = :provider', { provider: filters.provider });
    if (filters?.isActive !== undefined) qb.andWhere('t.is_active = :isActive', { is_active: filters.isActive });
    return qb.orderBy('t.connector_type').addOrderBy('t.provider').addOrderBy('t.name').getMany();
  }

  async createTemplate(
    actorId: string,
    data: Partial<IntegrationTemplate>
  ): Promise<IntegrationTemplate> {
    const template = this.templateRepo.create({
      ...data,
      is_active: true,
      version: 1,
    });
    return this.templateRepo.save(template);
  }

  // ==================== MAPPING MANAGEMENT ====================

  async getMappings(
    organizationId: string,
    connectorId: string,
    entityType?: EntityType
  ): Promise<IntegrationMapping[]> {
    const qb = this.mappingRepo
      .createQueryBuilder('m')
      .where('m.connector_id = :connectorId', { connectorId })
      .andWhere('m.organization_id = :organizationId', { organizationId });

    if (entityType) qb.andWhere('m.entity_type = :entityType', { entityType });

    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  async getMappingStats(organizationId: string, connectorId: string): Promise<{
    total: number;
    synced: number;
    pending: number;
    conflict: number;
    error: number;
    byEntity: Record<EntityType, { total: number; synced: number; conflict: number }>;
  }> {
    const mappings = await this.mappingRepo.find({
      where: { connector_id: connectorId, organization_id: organizationId },
    });

    const stats = {
      total: mappings.length,
      synced: 0,
      pending: 0,
      conflict: 0,
      error: 0,
      byEntity: {} as Record<EntityType, { total: number; synced: number; conflict: number }>,
    };

    for (const mapping of mappings) {
      switch (mapping.sync_status) {
        case 'synced':
          stats.synced++;
          break;
        case 'pending':
          stats.pending++;
          break;
        case 'conflict':
          stats.conflict++;
          break;
        case 'error':
          stats.error++;
          break;
      }

      if (!stats.byEntity[mapping.entity_type as EntityType]) {
        stats.byEntity[mapping.entity_type as EntityType] = { total: 0, synced: 0, conflict: 0 };
      }
      stats.byEntity[mapping.entity_type as EntityType].total++;
      if (mapping.sync_status === 'synced') stats.byEntity[mapping.entity_type as EntityType].synced++;
      if (mapping.sync_status === 'conflict') stats.byEntity[mapping.entity_type as EntityType].conflict++;
    }

    return stats;
  }

  async resolveMappingConflict(
    organizationId: string,
    mappingId: string,
    actorId: string,
    resolution: 'source_wins' | 'destination_wins' | 'merge',
    mergedValues?: Record<string, any>
  ): Promise<IntegrationMapping> {
    const mapping = await this.mappingRepo.findOne({
      where: { id: mappingId, organization_id: organizationId },
    });

    if (!mapping) {
      throw new NotFoundException('Mapping not found');
    }

    if (mapping.sync_status !== 'conflict') {
      throw new BadRequestException('Mapping is not in conflict state');
    }

    switch (resolution) {
      case 'source_wins':
        // Already has source values in field_values
        mapping.sync_status = 'synced';
        break;
      case 'destination_wins':
        // Would need to fetch destination values - for now just mark as resolved
        mapping.sync_status = 'synced';
        break;
      case 'merge':
        if (mergedValues) {
          mapping.field_values = { ...mapping.field_values, ...mergedValues };
        }
        mapping.sync_status = 'synced';
        break;
    }

    mapping.version += 1;
    mapping.checksum = this.calculateChecksum(mapping.field_values);
    mapping.last_synced_at = new Date();

    const saved = await this.mappingRepo.save(mapping);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'integration_mapping_conflict_resolved',
      resource_type: 'integration_mapping',
      resource_id: mappingId,
      metadata: { resolution },
    });

    return saved;
  }

  // ==================== LOGS ====================

  async getSyncLogs(
    organizationId: string,
    filters?: {
      connectorId?: string;
      syncRunId?: string;
      level?: 'info' | 'warn' | 'error' | 'debug';
      entityType?: EntityType;
      fromDate?: Date;
      toDate?: Date;
      limit?: number;
      offset?: number;
    }
  ): Promise<{ data: IntegrationSyncLog[]; total: number }> {
    const qb = this.logRepo
      .createQueryBuilder('l')
      .where('l.organization_id = :orgId', { org_id: organizationId });

    if (filters?.connectorId) qb.andWhere('l.connector_id = :connectorId', { connectorId: filters.connectorId });
    if (filters?.syncRunId) qb.andWhere('l.sync_run_id = :syncRunId', { syncRunId: filters.syncRunId });
    if (filters?.level) qb.andWhere('l.level = :level', { level: filters.level });
    if (filters?.entityType) qb.andWhere('l.entity_type = :entityType', { entityType: filters.entityType });
    if (filters?.fromDate) qb.andWhere('l.created_at >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('l.created_at <= :toDate', { toDate: filters.toDate });

    const total = await qb.getCount();

    qb.orderBy('l.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();

    return { data, total };
  }

  private logError(
    connector: IntegrationConnector,
    sync: SyncRun,
    entityType: EntityType,
    entity: any,
    error: Error
  ): void {
    const log = this.logRepo.create({
      connector_id: connector.id,
      organization_id: connector.organization_id,
      sync_run_id: sync.id,
      level: 'error',
      message: `Sync failed for ${entityType}: ${error.message}`,
      details: { stack: error.stack || error.message },
      entity_type: entityType,
      entity_id: this.extractEntityId(entity, entityType),
    });
    this.logRepo.save(log).catch(() => {});
  }

  // ==================== ANALYTICS ====================

  async getConnectorStats(organizationId: string): Promise<{
    total: number;
    active: number;
    paused: number;
    draft: number;
    error: number;
    byType: Record<ConnectorType, number>;
    byProvider: Record<string, number>;
    totalSyncsToday: number;
    successfulSyncsToday: number;
    failedSyncsToday: number;
    totalRecordsSyncedToday: number;
  }> {
    const connectors = await this.connectorRepo.find({ where: { organization_id: organizationId } });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const syncsToday = await this.syncRunRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today) },
    });

    const successfulToday = await this.syncRunRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today), status: SyncRunStatus.COMPLETED },
    });

    const failedToday = await this.syncRunRepo.count({
      where: { organization_id: organizationId, created_at: MoreThan(today), status: In([SyncRunStatus.FAILED, SyncRunStatus.PARTIAL]) },
    });

    const recordsSynced = await this.syncRunRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { org_id: organizationId })
      .andWhere('s.created_at >= :today', { today })
      .select('SUM(s.records_succeeded)', 'total')
      .getRawOne();

    return {
      total: connectors.length,
      active: connectors.filter((c) => c.status === ConnectorStatus.ACTIVE).length,
      paused: connectors.filter((c) => c.status === ConnectorStatus.PAUSED).length,
      draft: connectors.filter((c) => c.status === ConnectorStatus.DRAFT).length,
      error: connectors.filter((c) => c.status === ConnectorStatus.ERROR).length,
      byType: connectors.reduce((acc, c) => ({ ...acc, [c.connector_type]: (acc[c.connector_type] || 0) + 1 }),
        Object.fromEntries(Object.values(ConnectorType).map((type) => [type, 0])) as Record<ConnectorType, number>),
      byProvider: connectors.reduce((acc, c) => ({ ...acc, [c.provider]: (acc[c.provider] || 0) + 1 }), {}),
      totalSyncsToday: syncsToday,
      successfulSyncsToday: successfulToday,
      failedSyncsToday: failedToday,
      totalRecordsSyncedToday: parseInt(recordsSynced?.total || '0', 10),
    };
  }

  async getProviderInfo(): Promise<Array<{
    provider: string;
    name: string;
    capabilities: ProviderCapabilities;
    authType: string;
    supportedEntities: EntityType[];
  }>> {
    const providers = this.providerRegistry.getAllProviders();
    return providers.map((provider) => {
      const metadata = this.providerRegistry.getProviderMetadata(provider);
      return {
        provider,
        name: metadata?.name || provider,
        capabilities: metadata?.capabilities || {
          supportedEntities: [],
          supportedOperations: { read: false, write: false, delete: false, webhook: false, bulk: false },
          rateLimits: { requestsPerSecond: 0, requestsPerMinute: 0, requestsPerHour: 0, burstAllowance: 0 },
          authType: 'custom',
          paginationType: 'none',
          maxBatchSize: 1,
        },
        authType: metadata?.authType || 'unknown',
        supportedEntities: metadata?.supportedEntities || [],
      };
    });
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private getDefaultTemplates(): DeepPartial<IntegrationTemplate>[] {
    return [
      {
        connector_type: ConnectorType.ECOMMERCE,
        provider: IntegrationProvider.SHOPIFY,
        name: 'Shopify Integration',
        description: 'Shopify e-commerce platform integration for products, orders, customers, and inventory',
        default_config: {
          shop_domain: '',
          api_version: '2024-01',
        },
        required_fields: [
          { name: 'shop_domain', label: 'Shop Domain', type: 'string', required: true, description: 'Your Shopify store domain (e.g., mystore.myshopify.com)' },
          { name: 'access_token', label: 'Access Token', type: 'password', required: true, description: 'Private app access token or OAuth token' },
        ],
        optional_fields: [],
        default_field_mapping: {
          product: {
            external_id: 'id',
            name: 'title',
            description: 'body_html',
            sku: 'variants[0].sku',
            unit_price: 'variants[0].price',
            category: 'product_type',
          },
          order: {
            external_id: 'id',
            customer_id: 'customer.id',
            order_date: 'created_at',
            total_amount: 'total_price',
            currency: 'currency',
            status: 'financial_status',
          },
          customer: {
            external_id: 'id',
            email: 'email',
            first_name: 'first_name',
            last_name: 'last_name',
            phone: 'phone',
            company_name: 'default_address.company',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.BIDIRECTIONAL,
          entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.CUSTOMER, EntityType.ORDER, EntityType.INVENTORY],
          batchSize: 100,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.CUSTOMER, EntityType.ORDER, EntityType.INVENTORY, EntityType.LOCATION],
        provider_metadata: { platform: 'shopify', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.ERP,
        provider: IntegrationProvider.SAP,
        name: 'SAP S/4HANA Integration',
        description: 'SAP S/4HANA ERP integration for procurement, finance, and inventory',
        default_config: {
          host: '',
          port: '443',
          client: '',
          use_oauth: true,
          token_url: '',
        },
        required_fields: [
          { name: 'host', label: 'SAP Host', type: 'string', required: true },
          { name: 'client_id', label: 'Client ID', type: 'string', required: true },
          { name: 'client_secret', label: 'Client Secret', type: 'password', required: true },
          { name: 'token_url', label: 'Token URL', type: 'string', required: true },
        ],
        optional_fields: [],
        default_field_mapping: {
          product: {
            external_id: 'Product',
            name: 'ProductDescription',
            description: 'ProductDescription',
            sku: 'Product',
            unit_price: 'Price',
            category: 'ProductCategory',
            uom: 'BaseUnit',
          },
          supplier: {
            external_id: 'Supplier',
            name: 'SupplierName',
            email: 'EmailAddress',
            phone: 'PhoneNumber',
            address: 'Address',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.INBOUND,
          entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.SUPPLIER, EntityType.CUSTOMER, EntityType.ORDER, EntityType.INVOICE],
          batchSize: 500,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.SUPPLIER, EntityType.CUSTOMER, EntityType.ORDER, EntityType.INVOICE, EntityType.INVENTORY],
        provider_metadata: { platform: 'sap', apiType: 'OData' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.ERP,
        provider: IntegrationProvider.NETSUITE,
        name: 'NetSuite Integration',
        description: 'Oracle NetSuite ERP integration',
        default_config: {
          account_id: '',
          use_token_based_auth: true,
        },
        required_fields: [
          { name: 'account_id', label: 'Account ID', type: 'string', required: true },
          { name: 'consumer_key', label: 'Consumer Key', type: 'string', required: true },
          { name: 'consumer_secret', label: 'Consumer Secret', type: 'password', required: true },
          { name: 'token_id', label: 'Token ID', type: 'string', required: true },
          { name: 'token_secret', label: 'Token Secret', type: 'password', required: true },
        ],
        optional_fields: [],
        default_field_mapping: {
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
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.BIDIRECTIONAL,
          entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.CUSTOMER, EntityType.SUPPLIER, EntityType.ORDER, EntityType.INVOICE, EntityType.INVENTORY],
          batchSize: 500,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.PRODUCT, EntityType.CATEGORY, EntityType.CUSTOMER, EntityType.SUPPLIER, EntityType.ORDER, EntityType.INVOICE, EntityType.INVENTORY],
        provider_metadata: { platform: 'netsuite', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.CRM,
        provider: IntegrationProvider.SALESFORCE,
        name: 'Salesforce Integration',
        description: 'Salesforce CRM integration for leads, contacts, opportunities, and orders',
        default_config: {
          instance_url: '',
          api_version: 'v58.0',
        },
        required_fields: [
          { name: 'client_id', label: 'Client ID', type: 'string', required: true },
          { name: 'client_secret', label: 'Client Secret', type: 'password', required: true },
          { name: 'refresh_token', label: 'Refresh Token', type: 'password', required: true },
          { name: 'instance_url', label: 'Instance URL', type: 'string', required: true },
        ],
        optional_fields: [],
        default_field_mapping: {
          customer: {
            external_id: 'Id',
            name: 'Name',
            email: 'Email',
            phone: 'Phone',
            address: 'BillingAddress',
          },
          lead: {
            external_id: 'Id',
            first_name: 'FirstName',
            last_name: 'LastName',
            email: 'Email',
            phone: 'Phone',
            company_name: 'Company',
            status: 'Status',
          },
          opportunity: {
            external_id: 'Id',
            name: 'Name',
            amount: 'Amount',
            stage: 'StageName',
            close_date: 'CloseDate',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.BIDIRECTIONAL,
          entities: [EntityType.CUSTOMER, EntityType.CONTACT, EntityType.LEAD, EntityType.OPPORTUNITY, EntityType.ORDER],
          batchSize: 200,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.CUSTOMER, EntityType.CONTACT, EntityType.LEAD, EntityType.OPPORTUNITY, EntityType.ORDER, EntityType.PRODUCT],
        provider_metadata: { platform: 'salesforce', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.ACCOUNTING,
        provider: IntegrationProvider.QUICKBOOKS,
        name: 'QuickBooks Online Integration',
        description: 'QuickBooks Online accounting integration for customers, vendors, invoices, and payments',
        default_config: {
          realm_id: '',
          environment: 'sandbox',
        },
        required_fields: [
          { name: 'realm_id', label: 'Realm ID (Company ID)', type: 'string', required: true },
          { name: 'access_token', label: 'Access Token', type: 'password', required: true },
          { name: 'refresh_token', label: 'Refresh Token', type: 'password', required: true },
          { name: 'client_id', label: 'Client ID', type: 'string', required: true },
          { name: 'client_secret', label: 'Client Secret', type: 'password', required: true },
        ],
        optional_fields: [
          { name: 'environment', label: 'Environment', type: 'select', required: false, options: [{ value: 'sandbox', label: 'Sandbox' }, { value: 'production', label: 'Production' }], defaultValue: 'sandbox' },
        ],
        default_field_mapping: {
          customer: {
            external_id: 'Id',
            name: 'DisplayName',
            email: 'PrimaryEmailAddr.Address',
            phone: 'PrimaryPhone.FreeFormNumber',
            address: 'BillAddr',
          },
          supplier: {
            external_id: 'Id',
            name: 'DisplayName',
            email: 'PrimaryEmailAddr.Address',
            phone: 'PrimaryPhone.FreeFormNumber',
            address: 'BillAddr',
          },
          invoice: {
            external_id: 'Id',
            invoice_number: 'DocNumber',
            invoice_date: 'TxnDate',
            due_date: 'DueDate',
            total_amount: 'TotalAmt',
            tax_amount: 'TxnTaxDetail.TotalTax',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.BIDIRECTIONAL,
          entities: [EntityType.CUSTOMER, EntityType.SUPPLIER, EntityType.INVOICE, EntityType.PAYMENT, EntityType.PRODUCT],
          batchSize: 100,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.CUSTOMER, EntityType.SUPPLIER, EntityType.PRODUCT, EntityType.CATEGORY, EntityType.INVOICE, EntityType.PAYMENT, EntityType.ORDER],
        provider_metadata: { platform: 'quickbooks', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.LOGISTICS,
        provider: IntegrationProvider.SHIPROCKET,
        name: 'Shiprocket Integration',
        description: 'Shiprocket logistics and shipping integration',
        default_config: {
          base_url: 'https://apiv2.shiprocket.in/v1/external',
        },
        required_fields: [
          { name: 'email', label: 'Email', type: 'string', required: true },
          { name: 'password', label: 'Password', type: 'password', required: true },
        ],
        optional_fields: [],
        default_field_mapping: {
          shipment: {
            external_id: 'id',
            tracking_number: 'tracking_number',
            status: 'status',
            carrier: 'courier_name',
            shipped_date: 'shipped_date',
            delivered_date: 'delivered_date',
          },
          order: {
            external_id: 'id',
            order_number: 'order_id',
            status: 'status',
            shipped_date: 'created_at',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.INBOUND,
          entities: [EntityType.SHIPMENT, EntityType.ORDER],
          batchSize: 50,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.SHIPMENT, EntityType.ORDER, EntityType.LOCATION],
        provider_metadata: { platform: 'shiprocket', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.PAYMENT,
        provider: IntegrationProvider.RAZORPAY,
        name: 'Razorpay Integration',
        description: 'Razorpay payment gateway integration for payments, invoices, and subscriptions',
        default_config: {
          base_url: 'https://api.razorpay.com/v1',
        },
        required_fields: [
          { name: 'key_id', label: 'Key ID', type: 'string', required: true },
          { name: 'key_secret', label: 'Key Secret', type: 'password', required: true },
        ],
        optional_fields: [],
        default_field_mapping: {
          payment: {
            external_id: 'id',
            amount: 'amount',
            currency: 'currency',
            status: 'status',
            method: 'method',
            created_at: 'created_at',
          },
          invoice: {
            external_id: 'id',
            invoice_number: 'invoice_number',
            amount: 'amount',
            status: 'status',
            due_date: 'due_date',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.INBOUND,
          entities: [EntityType.PAYMENT, EntityType.INVOICE, EntityType.CUSTOMER, EntityType.ORDER],
          batchSize: 100,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.PAYMENT, EntityType.INVOICE, EntityType.CUSTOMER, EntityType.ORDER, EntityType.SUBSCRIPTION],
        provider_metadata: { platform: 'razorpay', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
      {
        connector_type: ConnectorType.PAYMENT,
        provider: IntegrationProvider.STRIPE,
        name: 'Stripe Integration',
        description: 'Stripe payment platform integration for payments, subscriptions, and invoices',
        default_config: {
          base_url: 'https://api.stripe.com/v1',
        },
        required_fields: [
          { name: 'secret_key', label: 'Secret Key', type: 'password', required: true },
        ],
        optional_fields: [
          { name: 'webhook_secret', label: 'Webhook Secret', type: 'password', required: false },
        ],
        default_field_mapping: {
          payment: {
            external_id: 'id',
            amount: 'amount',
            currency: 'currency',
            status: 'status',
            customer_id: 'customer',
            created_at: 'created',
          },
          customer: {
            external_id: 'id',
            email: 'email',
            name: 'name',
            phone: 'phone',
            address: 'address',
          },
          subscription: {
            external_id: 'id',
            customer_id: 'customer',
            status: 'status',
            current_period_end: 'current_period_end',
          },
        },
        default_transform_rules: [],
        default_sync_config: {
          enabled: false,
          direction: SyncDirection.INBOUND,
          entities: [EntityType.PAYMENT, EntityType.INVOICE, EntityType.CUSTOMER, EntityType.SUBSCRIPTION, EntityType.PRODUCT],
          batchSize: 100,
          retryConfig: { maxRetries: 3, backoffMultiplier: 2, initialDelayMs: 1000 },
          conflictResolution: 'source_wins',
        },
        supported_entities: [EntityType.PAYMENT, EntityType.INVOICE, EntityType.CUSTOMER, EntityType.SUBSCRIPTION, EntityType.PRODUCT, EntityType.PRICE_LIST],
        provider_metadata: { platform: 'stripe', apiType: 'REST' },
        is_featured: true,
        is_active: true,
        version: 1,
      },
    ];
  }
}
