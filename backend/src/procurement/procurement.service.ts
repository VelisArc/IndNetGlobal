import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, In, Not } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditLog } from '../audit/entities/audit-log.entity';
import {
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from '../inbound/entities/inbound.entity';
import {
  ACTIVE_RETURN_STATUSES,
  InboundReturn,
} from '../inbound/entities/inbound-return.entity';
import { Invoice } from '../payment/entities';
import { invoiceCents } from '../payment/invoice-money';
import {
  InboundLineEvidence,
  InboundLineReturnEvidence,
  reconcilePurchaseOrder,
} from './three-way-match';
import { csvFilename, serializeCsv } from '../utils/csv.util';
import { Blueprint } from './entities/blueprint.entity';
import { Product } from '../catalog/entities/product.entity';
import { BlueprintItem } from './entities/blueprint-item.entity';
import { SupplierProductMatch } from './entities/supplier-product-match.entity';
import { QuoteRequest } from './entities/quote-request.entity';
import { Quote } from './entities/quote.entity';
import { QuoteLineItem } from './entities/quote-line-item.entity';
import { Approval } from './entities/approval.entity';
import { PurchaseOrder } from './entities/purchase-order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Shipment } from './entities/shipment.entity';
import { ShipmentItem } from './entities/shipment-item.entity';
import { Delivery } from './entities/delivery.entity';
import { ApprovalPolicy } from './entities/approval-policy.entity';
import { isOpenApproval } from './approval-state';
import { ApprovalStep } from './entities/approval-step.entity';
import { Budget } from './entities/budget.entity';
import { CostCenter } from './entities/cost-center.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { SupplierBlacklist } from './entities/supplier-blacklist.entity';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';
import { PlatformFlagsService } from '../platform-flags/platform-flags.service';
import { PoAutomationJob } from './entities/po-automation-job.entity';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { isUniqueViolation } from '../utils/db-error.util';
import {
  optionalDate,
  requireDate,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

export interface CreateBlueprintDto {
  name: string;
  description?: string;
  status?: string;
  organization_id: string;
  product_id?: string;
  target_completion_date?: Date;
  estimated_cost?: number;
  tags?: string[];
  assembly_workflow?: any[];
  qc_checkpoints?: any[];
  packaging_info?: Record<string, any>;
}

export interface CreateBomItemDto {
  component_name: string;
  component_code?: string;
  description?: string;
  product_id?: string;
  quantity: number;
  unit?: string;
  target_cost?: number;
  target_lead_time_days?: number;
  is_critical?: boolean;
  parent_item_id?: string;
  sort_order?: number;
}

export interface CreateSupplierMatchDto {
  supplier_profile_id: string;
  role?: string;
  unit_cost?: number;
  lead_time_days?: number;
  moq?: number;
  reliability_score?: number;
  region?: string;
  payment_terms?: string;
  capacity_per_month?: number;
  last_price?: number;
  delivery_rating?: number;
  quality_rating?: number;
  response_time_rating?: number;
  notes?: string;
  validity_period?: number;
}

export interface CreateQuoteRequestDto {
  blueprint_id?: string;
  title?: string;
  message?: string;
  status?: string;
  priority?: string;
  category?: string;
  target_price?: number;
  budget_estimate?: number;
  deadline?: Date;
  expected_delivery?: Date;
  shipping_terms?: string;
  payment_terms?: string;
  confidentiality_level?: string;
  response_deadline?: Date;
  response_format?: string;
  supplier_ids?: string[];
  invited_supplier_ids?: string[];
}

export interface SubmitQuoteDto {
  quote_request_id: string;
  supplier_profile_id: string;
  supplier_reference?: string;
  total_amount?: number;
  currency?: string;
  status?: string;
  valid_until?: Date;
  notes?: string;
  terms_conditions?: string;
  delivery_schedule?: any[];
  warranty_terms?: string;
  shipping_cost?: number;
  tax_amount?: number;
  discounts?: number;
  line_items: QuoteLineItemDto[];
}

export interface QuoteLineItemDto {
  bom_item_id?: string;
  component_name: string;
  quantity: number;
  unit_price: number;
  lead_time_days?: number;
  moq?: number;
  specifications?: any;
  quality_requirements?: string;
  testing_standards?: string;
  packaging_requirements?: string;
  warranty_period?: number;
}

export interface CreateApprovalDto {
  resource_type: string;
  resource_id: string;
  requested_by_user_id?: string;
  approver_user_id?: string;
  comment?: string;
  priority?: string;
  policy_id?: string;
  metadata?: Record<string, any>;
}

export interface DecideApprovalDto {
  status: 'approved' | 'rejected' | 'needs_revision' | 'escalated';
  approver_user_id?: string;
  comment?: string;
  next_step?: string;
}

export interface CreatePoFromQuoteDto {
  quote_id: string;
  po_number?: string;
  status?: string;
  shipping_address?: any;
  billing_address?: any;
  payment_terms?: string;
  delivery_date?: Date;
  incoterms?: string;
  tax_details?: any;
  shipping_method?: string;
  notes?: string;
}

export interface UpdatePoDto {
  status?: string;
  notes?: string;
  shipping_address?: any;
  billing_address?: any;
}

export interface PaginationOptions {
  page?: number;
  limit?: number;
}

@Injectable()
export class ProcurementService {
  private readonly logger = new Logger(ProcurementService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Blueprint)
    private readonly blueprintRepo: Repository<Blueprint>,
    @InjectRepository(BlueprintItem)
    private readonly blueprintItemRepo: Repository<BlueprintItem>,
    @InjectRepository(SupplierProductMatch)
    private readonly supplierMatchRepo: Repository<SupplierProductMatch>,
    @InjectRepository(QuoteRequest)
    private readonly quoteReqRepo: Repository<QuoteRequest>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLineItem)
    private readonly quoteLineItemRepo: Repository<QuoteLineItem>,
    @InjectRepository(Approval)
    private readonly approvalRepo: Repository<Approval>,
    @InjectRepository(ApprovalPolicy)
    private readonly approvalPolicyRepo: Repository<ApprovalPolicy>,
    @InjectRepository(ApprovalStep)
    private readonly approvalStepRepo: Repository<ApprovalStep>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(ShipmentItem)
    private readonly shipmentItemRepo: Repository<ShipmentItem>,
    @InjectRepository(Budget)
    private readonly budgetRepo: Repository<Budget>,
    @InjectRepository(CostCenter)
    private readonly costCenterRepo: Repository<CostCenter>,
    @InjectRepository(SupplierProfile)
    private readonly supplierProfileRepo: Repository<SupplierProfile>,
    @InjectRepository(SupplierBlacklist)
    private readonly supplierBlacklistRepo: Repository<SupplierBlacklist>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    @Optional() private readonly flags?: PlatformFlagsService,
  ) {}

  // ============================================================
  // Blueprint Operations
  // ============================================================

  async createBlueprint(
    orgId: string,
    dto: CreateBlueprintDto,
    actorId?: string,
  ): Promise<Blueprint> {
    const fields = await this.normalizeBlueprintFields(orgId, dto, true);
    const blueprint = this.blueprintRepo.create({
      ...fields,
      organization_id: orgId,
      status: fields.status || 'draft',
    } as any);
    const saved = (await this.blueprintRepo.save(
      blueprint,
    )) as unknown as Blueprint;

    await this.audit(
      orgId,
      actorId,
      'blueprint.create',
      'blueprint',
      saved.id,
      { fields: Object.keys(fields) },
    );
    return saved;
  }

  private async normalizeBlueprintFields(orgId: string, dto: Partial<CreateBlueprintDto>, creating = false) {
    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Invalid blueprint');
    const allowed = ['name', 'description', 'status', 'product_id', 'target_completion_date', 'estimated_cost',
      'tags', 'assembly_workflow', 'qc_checkpoints', 'packaging_info', 'organization_id'];
    if (Object.keys(dto).some(key => !allowed.includes(key))) throw new BadRequestException('Unsupported blueprint fields');
    if (creating && !dto.name) throw new BadRequestException('name is required');
    const fields: Record<string, unknown> = {};
    if ('name' in dto) fields.name = requireString(dto.name, 'name', { required: true, min: 1, max: 300 });
    if ('description' in dto) fields.description = dto.description == null ? null : requireString(dto.description, 'description', { max: 10000 });
    if ('status' in dto) fields.status = requireString(dto.status, 'status', { required: true, min: 1, max: 20 });
    if ('estimated_cost' in dto) {
      const cost = dto.estimated_cost == null ? null : requireNumber(dto.estimated_cost, 'estimated_cost', { required: true, min: 0, max: 9999999999999.99 });
      if (cost !== null && Math.abs(cost * 100 - Math.round(cost * 100)) > 0.0001) throw new BadRequestException('estimated_cost must have at most two decimal places');
      fields.estimated_cost = cost;
    }
    if ('target_completion_date' in dto) {
      optionalDate(dto.target_completion_date, 'target_completion_date');
      fields.target_completion_date = dto.target_completion_date || null;
    }
    if ('product_id' in dto) {
      if (dto.product_id) {
        requireUuid(dto.product_id, 'product_id');
        const product = await this.dataSource.getRepository(Product).findOne({ where: [
          { id: dto.product_id, organization_id: orgId }, { id: dto.product_id, visibility: 'public' },
        ] });
        if (!product) throw new NotFoundException('Product not found');
      }
      fields.product_id = dto.product_id || null;
    }
    if ('tags' in dto) {
      if (!Array.isArray(dto.tags) || dto.tags.length > 50) throw new BadRequestException('tags must be an array of at most 50 strings');
      fields.tags = dto.tags.map(tag => requireString(tag, 'tag', { required: true, min: 1, max: 100 }));
    }
    for (const key of ['assembly_workflow', 'qc_checkpoints', 'packaging_info'] as const) {
      if (!(key in dto)) continue;
      const value = dto[key];
      if (value !== null && (typeof value !== 'object' || (key === 'packaging_info' ? Array.isArray(value) : !Array.isArray(value)))) {
        throw new BadRequestException(`Invalid ${key}`);
      }
      if (JSON.stringify(value)?.length > 65536) throw new BadRequestException(`${key} is too large`);
      fields[key] = value;
    }
    return fields;
  }

  async listBlueprints(
    orgId: string,
    page = 1,
    limit = 20,
  ): Promise<Blueprint[]> {
    return this.blueprintRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      relations: ['bom_items', 'quote_requests'],
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async getBlueprint(orgId: string, id: string): Promise<Blueprint> {
    const bp = await this.blueprintRepo.findOne({
      where: { id, organization_id: orgId },
      relations: [
        'bom_items',
        'bom_items.supplier_matches',
        'bom_items.supplier_matches.supplier_profile',
        'quote_requests',
        'quote_requests.quotes',
      ],
    });
    if (!bp) throw new NotFoundException('Blueprint not found');
    return bp;
  }

  async updateBlueprint(
    orgId: string,
    id: string,
    dto: Partial<CreateBlueprintDto>,
    actorId?: string,
  ): Promise<Blueprint> {
    await this.assertOwnership(orgId, id);
    const fields = await this.normalizeBlueprintFields(orgId, dto);
    if (!Object.keys(fields).length) throw new BadRequestException('Provide blueprint fields to update');
    await this.blueprintRepo.update({ id, organization_id: orgId }, { ...fields, updated_at: new Date() } as any);
    await this.audit(orgId, actorId, 'blueprint.update', 'blueprint', id);
    return this.getBlueprint(orgId, id);
  }

  async deleteBlueprint(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const bp = await this.getBlueprint(orgId, id);
    await this.blueprintRepo.remove(bp);
    await this.audit(orgId, actorId, 'blueprint.delete', 'blueprint', id);
  }

  // ============================================================
  // BOM Item Operations
  // ============================================================

  async addBomItem(
    orgId: string,
    blueprintId: string,
    dto: CreateBomItemDto,
    actorId?: string,
  ): Promise<BlueprintItem> {
    await this.assertOwnership(orgId, blueprintId);

    if (!dto || typeof dto !== 'object' || Array.isArray(dto)) throw new BadRequestException('Invalid BOM item');
    const { product_id, parent_item_id, ...fields } = dto;
    if (!fields.component_name || fields.quantity == null) throw new BadRequestException('component_name and quantity are required');
    const values = this.normalizeBomItemFields(fields);
    if (product_id) {
      requireUuid(product_id, 'product_id');
      const product = await this.dataSource.getRepository(Product).findOne({ where: [
        { id: product_id, organization_id: orgId }, { id: product_id, visibility: 'public' },
      ] });
      if (!product) throw new NotFoundException('Product not found');
    }
    if (parent_item_id) {
      requireUuid(parent_item_id, 'parent_item_id');
      if (!await this.blueprintItemRepo.findOne({ where: { id: parent_item_id, blueprint_id: blueprintId } })) {
        throw new NotFoundException('Parent BOM item not found');
      }
    }
    const item = this.blueprintItemRepo.create({
      ...values, ...(product_id ? { product_id } : {}), ...(parent_item_id ? { parent_item_id } : {}),
      blueprint_id: blueprintId, status: 'active',
    });
    const saved = await this.blueprintItemRepo.save(item);

    await this.audit(orgId, actorId, 'bom_item.create', 'bom_item', saved.id, {
      blueprint_id: blueprintId,
    });
    return saved;
  }

  async getBomItems(
    orgId: string,
    blueprintId: string,
  ): Promise<BlueprintItem[]> {
    // Verify the blueprint belongs to the caller's organisation first.
    const blueprint = await this.blueprintRepo.findOne({
      where: { id: blueprintId, organization_id: orgId },
    });
    if (!blueprint) throw new NotFoundException('Blueprint not found');
    return this.blueprintItemRepo.find({
      where: { blueprint_id: blueprintId },
      order: { sort_order: 'ASC' },
      relations: ['supplier_matches'],
    });
  }

  async getBomItem(orgId: string, bomItemId: string): Promise<BlueprintItem> {
    const item = await this.blueprintItemRepo.findOne({
      where: { id: bomItemId },
      relations: ['blueprint', 'supplier_matches'],
    });
    if (!item || item.blueprint?.organization_id !== orgId) {
      throw new NotFoundException('BOM item not found');
    }
    return item;
  }

  private normalizeBomItemFields(dto: Record<string, unknown>) {
    const allowed = ['component_name', 'component_code', 'description', 'quantity', 'unit', 'target_cost', 'target_lead_time_days', 'is_critical', 'sort_order'];
    if (!dto || typeof dto !== 'object' || Array.isArray(dto) || !Object.keys(dto).length || Object.keys(dto).some(key => !allowed.includes(key))) {
      throw new BadRequestException('Provide valid BOM item fields');
    }
    const patch: Partial<Pick<BlueprintItem, 'component_name' | 'component_code' | 'description' | 'quantity' | 'unit' | 'target_cost' | 'target_lead_time_days' | 'is_critical' | 'sort_order'>> = {};
    if ('component_name' in dto) patch.component_name = requireString(dto.component_name, 'component_name', { required: true, min: 1, max: 300 });
    for (const [field, max] of [['component_code', 100], ['description', 4000], ['unit', 50]] as const) {
      if (field in dto) patch[field] = dto[field] == null || dto[field] === '' ? null : requireString(dto[field], field, { max });
    }
    for (const field of ['quantity', 'target_lead_time_days', 'sort_order'] as const) {
      if (!(field in dto)) continue;
      if (field === 'target_lead_time_days' && dto[field] == null) { patch[field] = null; continue; }
      const value = requireNumber(dto[field], field, { required: true, min: field === 'quantity' ? 1 : 0, max: 2147483647 })!;
      if (!Number.isInteger(value)) throw new BadRequestException(`${field} must be an integer`);
      patch[field] = value;
    }
    if ('target_cost' in dto) {
      const cost = dto.target_cost == null ? null : requireNumber(dto.target_cost, 'target_cost', { required: true, min: 0, max: 9999999999.99 });
      if (cost !== null && Math.abs(cost * 100 - Math.round(cost * 100)) > 0.0001) throw new BadRequestException('target_cost must have at most two decimal places');
      patch.target_cost = cost;
    }
    if ('is_critical' in dto) {
      if (typeof dto.is_critical !== 'boolean') throw new BadRequestException('is_critical must be a boolean');
      patch.is_critical = dto.is_critical;
    }
    return patch;
  }

  async updateBomItem(orgId: string, bomItemId: string, dto: Record<string, unknown>, actorId?: string): Promise<BlueprintItem> {
    const item = await this.getBomItem(orgId, bomItemId);
    const patch = this.normalizeBomItemFields(dto);
    await this.blueprintItemRepo.update(item.id, patch);
    await this.audit(orgId, actorId, 'bom_item.update', 'bom_item', item.id, { blueprint_id: item.blueprint_id, fields: Object.keys(patch) });
    return this.getBomItem(orgId, item.id);
  }

  async deleteBomItem(
    orgId: string,
    bomItemId: string,
    actorId?: string,
  ): Promise<void> {
    const item = await this.blueprintItemRepo.findOne({
      where: { id: bomItemId },
      relations: ['blueprint'],
    });
    if (!item || item.blueprint?.organization_id !== orgId) {
      throw new NotFoundException('BOM item not found');
    }

    await this.blueprintItemRepo.remove(item);
    await this.audit(orgId, actorId, 'bom_item.delete', 'bom_item', bomItemId);
  }

  // ============================================================
  // Supplier Matching
  // ============================================================

  async addSupplierMatch(
    orgId: string,
    bomItemId: string,
    dto: CreateSupplierMatchDto,
    actorId?: string,
  ): Promise<SupplierProductMatch> {
    const item = await this.blueprintItemRepo.findOne({
      where: { id: bomItemId },
      relations: ['blueprint'],
    });
    if (!item || item.blueprint?.organization_id !== orgId) {
      throw new NotFoundException('BOM item not found');
    }

    // Accept either an explicit supplier profile id or a supplier organisation
    // id (the UI often only knows the organisation). Never let an unknown id
    // reach the database as a raw constraint error.
    const raw = dto as CreateSupplierMatchDto & {
      supplier_org_id?: string;
      match_score?: unknown;
    };
    let profile: SupplierProfile | null = null;
    if (raw.supplier_profile_id) {
      profile = await this.supplierProfileRepo.findOne({
        where: { id: raw.supplier_profile_id },
      });
    } else if (raw.supplier_org_id) {
      requireUuid(raw.supplier_org_id, 'supplier_org_id');
      profile = await this.supplierProfileRepo.findOne({
        where: { org_id: raw.supplier_org_id },
      });
    }
    if (!profile) {
      throw new BadRequestException(
        'supplier_profile_id or supplier_org_id is required and must reference an existing supplier',
      );
    }

    const duplicate = await this.supplierMatchRepo.findOne({
      where: {
        bom_item_id: bomItemId,
        supplier_profile_id: profile.id,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        'This supplier is already matched to the BOM item',
      );
    }

    const numericFields: Array<keyof CreateSupplierMatchDto> = [
      'unit_cost',
      'lead_time_days',
      'moq',
      'reliability_score',
      'capacity_per_month',
      'last_price',
      'delivery_rating',
      'quality_rating',
      'response_time_rating',
      'validity_period',
    ];
    for (const field of numericFields) {
      if (raw[field] !== undefined && raw[field] !== null) {
        requireNumber(raw[field], String(field), { min: 0 });
      }
    }

    // Whitelist columns so stray client fields cannot hit the entity.
    const payload: Partial<SupplierProductMatch> = {
      bom_item_id: bomItemId,
      supplier_profile_id: profile.id,
      role: raw.role || 'primary',
      status: 'active',
    };
    const passthrough: Array<keyof CreateSupplierMatchDto> = [
      'unit_cost',
      'lead_time_days',
      'moq',
      'reliability_score',
      'region',
      'payment_terms',
      'capacity_per_month',
      'last_price',
      'delivery_rating',
      'quality_rating',
      'response_time_rating',
      'notes',
      'validity_period',
    ];
    for (const field of passthrough) {
      if (raw[field] !== undefined) {
        (payload as any)[field] = raw[field];
      }
    }

    const match = this.supplierMatchRepo.create(payload);
    const saved = await this.supplierMatchRepo.save(match);

    await this.audit(
      orgId,
      actorId,
      'supplier_match.create',
      'supplier_match',
      saved.id,
      { bom_item_id: bomItemId },
    );
    return saved;
  }

  async getSupplierMatches(
    orgId: string,
    bomItemId: string,
  ): Promise<SupplierProductMatch[]> {
    const item = await this.blueprintItemRepo.findOne({
      where: { id: bomItemId },
      relations: ['blueprint'],
    });
    if (!item || item.blueprint?.organization_id !== orgId) {
      throw new NotFoundException('BOM item not found');
    }
    return this.supplierMatchRepo.find({
      where: { bom_item_id: bomItemId },
      relations: ['supplier_profile'],
    });
  }

  // ============================================================
  // Legacy Quote Request Operations
  // ============================================================

  async createQuoteRequest(
    orgId: string,
    dto: CreateQuoteRequestDto,
    actorId?: string,
  ): Promise<QuoteRequest> {
    if (dto.blueprint_id) {
      await this.assertOwnership(orgId, dto.blueprint_id);
    }

    const rfq = this.quoteReqRepo.create({
      ...dto,
      organization_id: orgId,
      status: dto.status || 'draft',
      budget_estimate: dto.budget_estimate || dto.target_price,
      response_deadline: dto.response_deadline || dto.deadline,
      invited_supplier_ids: dto.invited_supplier_ids || dto.supplier_ids || [],
    } as any);
    const saved = (await this.quoteReqRepo.save(
      rfq,
    )) as unknown as QuoteRequest;

    await this.audit(
      orgId,
      actorId,
      'rfq.create',
      'quote_request',
      saved.id,
      dto,
    );
    return saved;
  }

  async listQuoteRequests(orgId: string): Promise<QuoteRequest[]> {
    return this.quoteReqRepo.find({
      where: { organization_id: orgId },
      relations: ['blueprint', 'quotes'],
      order: { created_at: 'DESC' },
    });
  }

  async sendQuoteRequest(
    orgId: string,
    rfqId: string,
    supplierIds: string[] = [],
    actorId?: string,
  ): Promise<QuoteRequest> {
    if (!orgId || !Array.isArray(supplierIds)) throw new BadRequestException('Invalid sourcing request');
    const result = await this.dataSource.transaction(async manager => {
      const requests = manager.getRepository(QuoteRequest);
      const lock = this.dataSource.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {};
      const rfq = await requests.findOne({ where: { id: rfqId, organization_id: orgId }, ...lock });
      if (!rfq) throw new NotFoundException('Sourcing request not found');
      if (!['draft', 'sent'].includes(rfq.status)) {
        throw new ConflictException('This sourcing request is no longer open for dispatch');
      }
      const blueprint = rfq.blueprint_id ? await manager.getRepository(Blueprint).findOne({
        where: { id: rfq.blueprint_id, organization_id: orgId },
        relations: ['bom_items', 'bom_items.supplier_matches'],
      }) : null;
      const inferred = (blueprint?.bom_items || []).flatMap(item => item.supplier_matches || [])
        .map(match => match.supplier_profile_id).filter(Boolean);
      const previous = new Set(rfq.invited_supplier_ids || []);
      const invited = [...new Set([...previous, ...supplierIds, ...inferred])];
      if (!invited.length) throw new BadRequestException('Select at least one supplier before sending this sourcing request');
      for (const id of invited) requireUuid(id, 'supplier_profile_id');
      const suppliers = await manager.getRepository(SupplierProfile).find({ where: { id: In(invited) } });
      if (suppliers.length !== invited.length || suppliers.some(s => s.org_id === orgId || s.is_blacklisted)) {
        throw new BadRequestException('One or more selected suppliers are unavailable');
      }
      const newlyInvited = suppliers.filter(s => !previous.has(s.id) || rfq.status === 'draft');
      if (rfq.status === 'sent' && !newlyInvited.length) {
        return { rfq, staged: [] as StagedNotifications[] };
      }
      rfq.status = 'sent';
      rfq.invited_supplier_ids = invited;
      rfq.sent_at = rfq.sent_at || new Date();
      const saved = await requests.save(rfq);
      const staged: StagedNotifications[] = [];
      for (const supplier of newlyInvited) {
        if (!supplier.org_id) continue;
        staged.push(await this.notificationService.stageWorkspaceNotification(manager, supplier.org_id, {
          type: 'rfq_received', title: 'New sourcing request available',
          body: (saved.title || 'A sourcing request') + ' is open for your quote response.',
          priority: saved.priority === 'high' ? 'high' : 'normal',
          metadata: { rfq_id: saved.id, buyer_org_id: orgId, action: '/workspace/inquiries' },
        }));
      }
      if (actorId) await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'rfq.send',
        resource_type: 'quote_request', resource_id: rfqId,
        metadata: { invited_supplier_count: newlyInvited.length },
      }, manager);
      return { rfq: saved, staged };
    });
    await this.notificationService.publishStaged(result.staged);
    return result.rfq;
  }

  // ============================================================
  // Quote Operations
  // ============================================================

  /**
   * `quote.total_amount` is the persisted line-item subtotal. Shipping, tax
   * and discounts are stored separately so the UI and the purchase-order
   * builder can present a consistent breakdown. Centralising the arithmetic
   * here prevents the old double-counting bug where an updated quote's total
   * already included charges and the PO builder added them a second time.
   */
  private quoteLineSubtotal(
    lineItems?: Array<{
      quantity?: any;
      unit_price?: any;
      total_price?: any;
    }>,
  ): number {
    if (!lineItems || lineItems.length === 0) return 0;
    const subtotal = lineItems.reduce((sum, line) => {
      const stored =
        line.total_price !== undefined && line.total_price !== null
          ? Number(line.total_price)
          : Number(line.quantity || 0) * Number(line.unit_price || 0);
      return sum + (Number.isFinite(stored) ? stored : 0);
    }, 0);
    return Math.round(subtotal * 100) / 100;
  }

  private quoteGrandTotal(quote: {
    total_amount?: any;
    shipping_cost?: any;
    tax_amount?: any;
    discounts?: any;
    line_items?: any[];
  }): number {
    const subtotal = quote.line_items?.length
      ? this.quoteLineSubtotal(quote.line_items)
      : Number(quote.total_amount || 0);
    const total =
      subtotal +
      Number(quote.shipping_cost || 0) +
      Number(quote.tax_amount || 0) -
      Number(quote.discounts || 0);
    return Math.round((Number.isFinite(total) ? total : 0) * 100) / 100;
  }

  async submitQuote(
    orgId: string,
    dto: SubmitQuoteDto,
    actorId?: string,
  ): Promise<Quote> {
    if (typeof dto?.quote_request_id !== 'string' || !dto.quote_request_id) {
      throw new BadRequestException(
        'quote_request_id (sourcing inquiry) is required',
      );
    }
    requireUuid(dto.quote_request_id, 'quote_request_id');
    if (dto.supplier_profile_id) requireUuid(dto.supplier_profile_id, 'supplier_profile_id');
    optionalDate(dto.valid_until, 'valid_until');

    if (dto.line_items !== undefined && !Array.isArray(dto.line_items)) {
      throw new BadRequestException('line_items must be an array');
    }
    for (const [index, line] of (dto.line_items || []).entries()) {
      requireFields(line, ['component_name', 'quantity', 'unit_price']);
      requireString(
        line.component_name,
        `line_items[${index}].component_name`,
        {
          min: 1,
          max: 300,
        },
      );
      requireNumber(line.quantity, `line_items[${index}].quantity`, {
        min: 1,
        required: true,
      });
      requireNumber(line.unit_price, `line_items[${index}].unit_price`, {
        min: 0,
        required: true,
      });
      const cents = invoiceCents(line.unit_price);
      if (!Number.isInteger(Number(line.quantity)) || Number(line.quantity) > 2147483647 || cents === undefined ||
          cents * BigInt(Number(line.quantity)) > 999999999999n) {
        throw new BadRequestException('Quote line quantity or price exceeds supported precision');
      }
      if (line.bom_item_id) requireUuid(line.bom_item_id, 'bom_item_id');
    }
    requireNumber(dto.shipping_cost, 'shipping_cost', { min: 0 });
    requireNumber(dto.tax_amount, 'tax_amount', { min: 0 });
    requireNumber(dto.discounts, 'discounts', { min: 0 });

    // Resolve the calling supplier before locking the sourcing parent. The
    // parent lock is shared with award decisions and dispatch.
    let supplier = dto.supplier_profile_id
      ? await this.supplierProfileRepo.findOne({ where: { id: dto.supplier_profile_id } }) : null;
    if (supplier && supplier.org_id !== orgId) {
      throw new BadRequestException('Supplier profile does not belong to your organization');
    }
    if (!supplier) supplier = await this.supplierProfileRepo.findOne({ where: { org_id: orgId } });
    if (!supplier) supplier = await this.ensureSupplierProfile(orgId);
    if (!supplier || supplier.org_id !== orgId || supplier.is_blacklisted) {
      throw new BadRequestException('Supplier profile is unavailable');
    }
    const supplierId = supplier.id;
    const result = await this.dataSource.transaction(async manager => {
      const lock = this.dataSource.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {};
      const rfq = await manager.getRepository(QuoteRequest).findOne({
        where: { id: dto.quote_request_id }, ...lock,
      });
      const inquiry = rfq ? null : await manager.getRepository(Inquiry).findOne({
        where: { id: dto.quote_request_id }, ...lock,
      });
      if (!rfq && !inquiry) throw new NotFoundException('Sourcing inquiry context not found');
      if (rfq && !rfq.invited_supplier_ids?.includes(supplierId)) {
        throw new BadRequestException('Supplier is not invited to this sourcing request');
      }
      if (inquiry && inquiry.supplier_org_id !== orgId) {
        throw new BadRequestException('You are not the supplier for this inquiry');
      }
      if ((rfq && rfq.status !== 'sent') ||
          (inquiry && (inquiry.status === 'closed' || inquiry.metadata?.cancelled))) {
        throw new ConflictException('This sourcing request is no longer open for quotes');
      }
      const quotes = manager.getRepository(Quote);
      const scope = rfq ? { quote_request_id: rfq.id } : { inquiry_id: inquiry!.id };
      if (await quotes.findOne({ where: { ...scope, status: 'accepted' } })) {
        throw new ConflictException('This sourcing request has already been awarded');
      }
      const bomIds = [...new Set((dto.line_items || []).map(line => line.bom_item_id).filter(Boolean))];
      if (bomIds.length) {
        if (!rfq?.blueprint_id || await manager.getRepository(BlueprintItem).count({
          where: { id: In(bomIds), blueprint_id: rfq.blueprint_id },
        }) !== bomIds.length) throw new BadRequestException('BOM items must belong to this sourcing request');
      }
      const computed = (dto.line_items || []).reduce(
        (sum, line) => sum + invoiceCents(line.unit_price)! * BigInt(Number(line.quantity)), 0n,
      );
      const totalCents = dto.line_items?.length ? computed : invoiceCents(dto.total_amount ?? 0);
      if (totalCents === undefined || totalCents > 999999999999999n) {
        throw new BadRequestException('Quote total must be a valid non-negative amount');
      }
      const total = Number(totalCents) / 100;
      if (!Number.isFinite(total) || total < 0 || total > 9999999999999.99) {
        throw new BadRequestException('Quote total must be a valid non-negative amount');
      }
      const quote = await quotes.save(quotes.create({
        quote_request_id: rfq?.id || null, inquiry_id: inquiry?.id || null,
        organization_id: orgId, supplier_profile_id: supplierId, status: 'submitted',
        supplier_reference: dto.supplier_reference, total_amount: total, currency: dto.currency || 'INR',
        valid_until: dto.valid_until, notes: dto.notes, terms_conditions: dto.terms_conditions,
        delivery_schedule: dto.delivery_schedule, warranty_terms: dto.warranty_terms,
        shipping_cost: dto.shipping_cost, tax_amount: dto.tax_amount, discounts: dto.discounts,
      }));
      const lines = manager.getRepository(QuoteLineItem);
      if (dto.line_items?.length) {
        await lines.save(dto.line_items.map(line => lines.create({
          quote_id: quote.id, bom_item_id: line.bom_item_id, component_name: line.component_name,
          quantity: Number(line.quantity), unit_price: Number(line.unit_price), lead_time_days: line.lead_time_days,
          moq: line.moq, specifications: line.specifications, quality_requirements: line.quality_requirements,
          testing_standards: line.testing_standards, packaging_requirements: line.packaging_requirements,
          warranty_period: line.warranty_period,
          total_price: Number(invoiceCents(line.unit_price)! * BigInt(Number(line.quantity))) / 100,
        })));
      }
      if (actorId) await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'quote.submit',
        resource_type: 'quote', resource_id: quote.id,
        metadata: { rfq_id: rfq?.id || null, inquiry_id: inquiry?.id || null },
      }, manager);
      const staged = await this.notificationService.stageWorkspaceNotification(
        manager, rfq?.organization_id || inquiry!.buyer_org_id, {
          type: 'quote_received', title: 'New supplier quote received', priority: 'normal',
          body: rfq ? 'A quote for ' + (rfq.title || 'sourcing request ' + rfq.id.slice(0, 8)) + ' is ready for comparison.'
            : 'A quote for inquiry regarding "' + (inquiry!.product_name || 'Materials Sourcing') + '" has been submitted.',
          metadata: rfq ? { quote_id: quote.id, rfq_id: rfq.id, action: '/workspace/quotes' }
            : { quote_id: quote.id, inquiry_id: inquiry!.id, action: '/workspace/inquiries' },
        },
      );
      return { id: quote.id, staged };
    });
    await this.notificationService.publishStaged([result.staged]);
    return this.getQuoteDetails(orgId, result.id);
  }

  async listQuotesForRfq(orgId: string, rfqId: string): Promise<Quote[]> {
    await this.ensureAccess(orgId, rfqId);
    const quotes = await this.quoteRepo.find({
      where: { quote_request_id: rfqId },
      relations: ['line_items', 'quote_request'],
      order: { created_at: 'DESC' },
    });

    const supplierIds = Array.from(
      new Set(quotes.map((q) => q.supplier_profile_id)),
    );
    if (supplierIds.length > 0) {
      const suppliers = await this.supplierProfileRepo.find({
        where: { id: In(supplierIds) },
      });
      const supplierMap = new Map(suppliers.map((s) => [s.id, s.company_name]));
      for (const q of quotes) {
        (q as any).supplier_name =
          supplierMap.get(q.supplier_profile_id) || 'Supplier';
      }
    }
    return quotes;
  }

  async listQuotes(orgId: string, page = 1, limit = 20): Promise<Quote[]> {
    // Resolve the owning records first, then query quotes by their indexed
    // foreign-key columns. This avoids a correlated EXISTS across the legacy
    // RFQ and inquiry schemas and keeps every branch scoped to this tenant.
    const [quoteRequests, inquiries] = await Promise.all([
      this.quoteReqRepo.find({
        select: ['id'],
        where: { organization_id: orgId },
      }),
      this.inquiryRepo.find({
        select: ['id'],
        where: [{ buyer_org_id: orgId }, { supplier_org_id: orgId }],
      }),
    ]);

    const quoteRequestIds = quoteRequests.map((request) => request.id);
    const inquiryIds = inquiries.map((inquiry) => inquiry.id);
    const quoteConditions: Array<Record<string, unknown>> = [
      { organization_id: orgId },
    ];
    if (quoteRequestIds.length) {
      quoteConditions.push({ quote_request_id: In(quoteRequestIds) });
    }
    if (inquiryIds.length) {
      quoteConditions.push({ inquiry_id: In(inquiryIds) });
    }

    const allQuotes = await this.quoteRepo.find({
      where: quoteConditions,
      relations: ['line_items', 'quote_request'],
      order: { created_at: 'DESC' },
    });

    const quoteInquiryIds = Array.from(
      new Set(allQuotes.map((quote) => quote.inquiry_id).filter(Boolean)),
    );
    const quoteInquiries = quoteInquiryIds.length
      ? await this.inquiryRepo.find({ where: { id: In(quoteInquiryIds) } })
      : [];
    const inquiryMap = new Map(
      quoteInquiries.map((inquiry) => [inquiry.id, inquiry]),
    );
    for (const quote of allQuotes) {
      if (quote.inquiry_id && inquiryMap.has(quote.inquiry_id)) {
        (quote as any).inquiry = inquiryMap.get(quote.inquiry_id);
      }
    }

    const supplierIds = Array.from(
      new Set(allQuotes.map((q) => q.supplier_profile_id).filter(Boolean)),
    );
    if (supplierIds.length > 0) {
      const suppliers = await this.supplierProfileRepo.find({
        where: { id: In(supplierIds) },
      });
      const supplierMap = new Map(suppliers.map((s) => [s.id, s.company_name]));
      for (const q of allQuotes) {
        (q as any).supplier_name =
          supplierMap.get(q.supplier_profile_id) || 'Supplier';
      }
    }
    return allQuotes;
  }

  async getQuote(orgId: string, quoteId: string): Promise<Quote> {
    return this.getQuoteDetails(orgId, quoteId);
  }

  async getQuoteDetails(orgId: string, quoteId: string): Promise<Quote> {
    const quote = await this.quoteRepo
      .createQueryBuilder('quote')
      .leftJoinAndSelect('quote.line_items', 'line_items')
      .leftJoinAndSelect('quote.quote_request', 'quote_request')
      .where('quote.id = :quoteId', { quoteId })
      .getOne();

    if (!quote) throw new NotFoundException('Quote not found');

    let hasAccess = quote.organization_id === orgId;
    if (!hasAccess && quote.quote_request) {
      hasAccess = quote.quote_request.organization_id === orgId;
    }
    if (quote.inquiry_id) {
      const inquiry = await this.inquiryRepo.findOne({
        where: { id: quote.inquiry_id },
      });
      if (inquiry) {
        if (!hasAccess) {
          hasAccess =
            inquiry.buyer_org_id === orgId || inquiry.supplier_org_id === orgId;
        }
        (quote as any).inquiry = inquiry;
      }
    }

    if (!hasAccess) {
      throw new NotFoundException('Quote not found');
    }

    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: quote.supplier_profile_id },
    });
    (quote as any).supplier_name = supplier?.company_name || 'Supplier';

    return quote;
  }

  // All buyer decisions lock the sourcing parent before the quote. This
  // serializes awards across different quotes for the same request.
  private async lockQuoteForDecision(
    manager: EntityManager,
    quoteId: string,
    orgId: string,
    supplier = false,
  ) {
    const quotes = manager.getRepository(Quote);
    const seed = await quotes.findOne({ where: { id: quoteId } });
    if (!seed) throw new NotFoundException('Quote not found');
    const lock =
      this.dataSource.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } }
        : {};
    let request: QuoteRequest | null = null;
    let buyer: string | undefined;
    if (seed.quote_request_id) {
      request = await manager.getRepository(QuoteRequest).findOne({
        where: { id: seed.quote_request_id },
        ...lock,
      });
      buyer = request?.organization_id;
    } else if (seed.inquiry_id) {
      const inquiry = await manager.getRepository(Inquiry).findOne({
        where: { id: seed.inquiry_id },
        ...lock,
      });
      buyer = inquiry?.buyer_org_id;
    }
    if (
      !buyer ||
      (supplier ? seed.organization_id !== orgId : buyer !== orgId)
    ) {
      throw new NotFoundException('Quote not found');
    }
    const quote = await quotes.findOne({ where: { id: quoteId }, ...lock });
    if (
      !quote ||
      quote.quote_request_id !== seed.quote_request_id ||
      quote.inquiry_id !== seed.inquiry_id
    ) {
      throw new ConflictException(
        'Quote sourcing context changed. Refresh and retry.',
      );
    }
    return {
      quote,
      request,
      scope: seed.quote_request_id
        ? { quote_request_id: seed.quote_request_id }
        : { inquiry_id: seed.inquiry_id },
    };
  }

  async acceptQuote(
    orgId: string,
    quoteId: string,
    actorId?: string,
  ): Promise<Quote> {
    return this.dataSource.transaction(async (manager) => {
      const { quote, request, scope } = await this.lockQuoteForDecision(
        manager,
        quoteId,
        orgId,
      );
      const quotes = manager.getRepository(Quote);
      if (!['submitted', 'pending', 'under_review'].includes(quote.status)) {
        if (quote.status === 'accepted') return quote;
        throw new BadRequestException(
          `Cannot accept quote in status: ${quote.status}`,
        );
      }
      // One award per RFQ/inquiry. A supplier can edit a losing quote back to
      // under_review; without this guard the buyer could accept it too and end
      // up with two accepted quotes and two POs for the same request.
      if (scope) {
        const alreadyAccepted = await quotes.findOne({
          where: { ...scope, status: 'accepted', id: Not(quoteId) },
        });
        if (alreadyAccepted) {
          throw new BadRequestException(
            'Another quote was already accepted for this request; a second award is not allowed',
          );
        }
      }
      quote.status = 'accepted';
      const saved = await quotes.save(quote);
      if (await this.flags?.isEnforcedEnabled('instant_po_generation', manager)) {
        if (!actorId) throw new ForbiddenException('An authenticated buyer is required for automatic ordering');
        await manager.getRepository(PoAutomationJob).save({
          organization_id: orgId, quote_id: quote.id, actor_id: actorId, status: 'pending',
        });
      }
      if (request) {
        request.status = 'awarded';
        await manager.getRepository(QuoteRequest).save(request);
        await quotes
          .createQueryBuilder()
          .update(Quote)
          .set({ status: 'not_selected' })
          .where('quote_request_id = :rfqId', { rfqId: quote.quote_request_id })
          .andWhere('id != :quoteId', { quoteId })
          .andWhere('status IN (:...statuses)', {
            statuses: ['submitted', 'pending', 'under_review'],
          })
          .execute();
      } else if (quote.inquiry_id) {
        // Inquiry-based quotes have no quote_request row, but awarding one must
        // still close the competing supplier quotes instead of leaving them
        // open indefinitely.
        await quotes
          .createQueryBuilder()
          .update(Quote)
          .set({ status: 'not_selected' })
          .where('inquiry_id = :inquiryId', { inquiryId: quote.inquiry_id })
          .andWhere('id != :quoteId', { quoteId })
          .andWhere('status IN (:...statuses)', {
            statuses: ['submitted', 'pending', 'under_review'],
          })
          .execute();
      }
      if (actorId)
        await manager.getRepository(AuditLog).save({
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'quote.accept',
          resource_type: 'quote',
          resource_id: quoteId,
          metadata: {
            rfq_id: quote.quote_request_id,
            amount: quote.total_amount,
          },
        });
      return saved;
    });
  }

  async rejectQuote(
    orgId: string,
    quoteId: string,
    reason?: string,
    actorId?: string,
  ): Promise<Quote> {
    return this.dataSource.transaction(async (manager) => {
      const { quote } = await this.lockQuoteForDecision(
        manager,
        quoteId,
        orgId,
      );
      if (['accepted', 'rejected', 'not_selected'].includes(quote.status)) {
        return quote;
      }
      quote.status = 'rejected';
      quote.notes = reason
        ? `${quote.notes || ''}\nRejected: ${reason}`.trim()
        : quote.notes;
      const saved = await manager.getRepository(Quote).save(quote);
      if (actorId)
        await manager.getRepository(AuditLog).save({
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'quote.reject',
          resource_type: 'quote',
          resource_id: quoteId,
          metadata: { reason },
        });
      return saved;
    });
  }

  async updateQuote(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<Quote> {
    await this.dataSource.transaction(async (manager) => {
      const { quote, request, scope } = await this.lockQuoteForDecision(
        manager,
        id,
        orgId,
        true,
      );
      quote.line_items = await manager
        .getRepository(QuoteLineItem)
        .find({ where: { quote_id: id } });

      // Only the supplier (quote submitter) can edit/negotiate charges
      if (quote.organization_id !== orgId) {
        throw new BadRequestException(
          'Only the supplier can edit quote charges',
        );
      }

      if (quote.status === 'accepted') {
        throw new BadRequestException('Cannot modify an accepted quote');
      }

      if (quote.status === 'rejected' || quote.status === 'not_selected') {
        const winner = await manager.getRepository(Quote).findOne({
          where: { ...scope, status: 'accepted' },
        });
        if (winner || request?.status === 'awarded') {
          throw new ConflictException(
            'This sourcing request has already been awarded',
          );
        }
        quote.status = 'under_review';
      }

      if (dto.shipping_cost !== undefined) {
        quote.shipping_cost = requireNumber(
          dto.shipping_cost,
          'shipping_cost',
          {
            min: 0,
          },
        );
      }
      if (dto.tax_amount !== undefined) {
        quote.tax_amount = requireNumber(dto.tax_amount, 'tax_amount', {
          min: 0,
        });
      }
      if (dto.discounts !== undefined) {
        quote.discounts = requireNumber(dto.discounts, 'discounts', { min: 0 });
      }
      if (dto.notes !== undefined) quote.notes = dto.notes;

      if (dto.line_items && Array.isArray(dto.line_items)) {
        for (const lineDto of dto.line_items) {
          const item = quote.line_items.find((li) => li.id === lineDto.id);
          if (item) {
            if (lineDto.quantity !== undefined) {
              item.quantity = requireNumber(lineDto.quantity, 'quantity', {
                min: 0,
              });
            }
            if (lineDto.unit_price !== undefined) {
              item.unit_price = requireNumber(
                lineDto.unit_price,
                'unit_price',
                {
                  min: 0,
                },
              );
            }
            item.total_price = Number(item.unit_price) * Number(item.quantity);
            if (lineDto.lead_time_days !== undefined) {
              item.lead_time_days = lineDto.lead_time_days;
            }
            await manager.getRepository(QuoteLineItem).save(item);
          }
        }
      }

      // Recalculate the line-item subtotal only. Shipping, tax and discounts are
      // stored separately and added when a purchase order is generated, so
      // including them here would double-count them downstream. A quote created
      // with only a lump-sum amount has no line items; keep that amount instead
      // of silently zeroing the quote on any edit.
      if (quote.line_items.length > 0) {
        const subtotal = quote.line_items.reduce(
          (sum, item) =>
            sum +
            Number(
              item.total_price ??
                Number(item.quantity || 0) * Number(item.unit_price || 0),
            ),
          0,
        );
        quote.total_amount = Math.round(subtotal * 100) / 100;
      }

      quote.updated_at = new Date();
      await manager.getRepository(Quote).save(quote);
      if (actorId)
        await manager.getRepository(AuditLog).save({
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'quote.update',
          resource_type: 'quote',
          resource_id: id,
          metadata: { total_amount: quote.total_amount },
        });
    });

    return this.getQuoteDetails(orgId, id);
  }

  async compareQuotes(orgId: string, rfqId: string): Promise<any[]> {
    await this.ensureAccess(orgId, rfqId);
    const quotes = await this.listQuotesForRfq(orgId, rfqId);

    // Build comparison matrix
    return quotes.map((q) => ({
      quote_id: q.id,
      supplier_id: q.supplier_profile_id,
      total_amount: q.total_amount,
      currency: q.currency,
      valid_until: q.valid_until,
      lead_time: q.line_items.reduce(
        (max, li) => Math.max(max, li.lead_time_days || 0),
        0,
      ),
      line_count: q.line_items.length,
      status: q.status,
    }));
  }

  // ============================================================
  // Approval Operations
  // ============================================================

  async requestApproval(
    orgId: string,
    dto: CreateApprovalDto,
    actorId?: string,
  ): Promise<Approval> {
    requireFields(dto, ['resource_type', 'resource_id']);
    requireString(dto.resource_type, 'resource_type', { max: 100 });
    requireString(dto.resource_id, 'resource_id', { max: 100 });
    const metadata = {
      ...(dto.metadata || {}),
      ...(await this.buildApprovalResourceMetadata(
        orgId,
        dto.resource_type,
        dto.resource_id,
      )),
    };
    const result = await this.dataSource.transaction(async manager => {
      if (dto.approver_user_id && !await manager.getRepository(User).exist({ where: {
        id: dto.approver_user_id, organization_id: orgId, status: 'active',
      } })) throw new NotFoundException('Active workspace approver not found');
      const approvals = manager.getRepository(Approval);
      let policyId: string | undefined;
      if (['purchase_order', 'po'].includes(dto.resource_type)) {
        const lock = this.dataSource.options.type === 'postgres' ? { mode: 'pessimistic_write' as const } : undefined;
        const po = await manager.getRepository(PurchaseOrder).findOne({
          where: { id: dto.resource_id, organization_id: orgId }, ...(lock ? { lock } : {}),
        });
        if (!po) throw new NotFoundException('Purchase order not found');
        if (po.status !== 'pending_approval') throw new ConflictException('Purchase order is not awaiting approval');
        if (await approvals.findOne({ where: { organization_id: orgId, resource_id: po.id, resource_type: In(['purchase_order', 'po']) } })) {
          throw new ConflictException('A purchase order approval already exists');
        }
        const policies = await manager.getRepository(ApprovalPolicy).find({ where: { organization_id: orgId, is_active: true } });
        const policy = policies.filter(p => (!p.rules?.currency || p.rules.currency.toUpperCase() === (po.currency || 'INR').toUpperCase()) &&
          Number(po.total_amount) >= Number(p.rules?.min_amount ?? 0) && Number(po.total_amount) <= Number(p.rules?.max_amount ?? Infinity))
          .sort((a, b) => Number(b.rules?.required_approvers ?? 1) - Number(a.rules?.required_approvers ?? 1))[0];
        policyId = policy?.id;
        metadata.required_approvers = Number(policy?.rules?.required_approvers ?? 1);
        delete metadata.approval_votes;
      }
      const saved = await approvals.save(approvals.create({
        resource_type: dto.resource_type, resource_id: dto.resource_id, approver_user_id: dto.approver_user_id,
        comment: dto.comment, priority: dto.priority, policy_id: policyId,
        organization_id: orgId, requested_by_user_id: actorId || dto.requested_by_user_id,
        status: 'pending', metadata,
      }));
      if (actorId) await manager.getRepository(AuditLog).save({
        organization_id: orgId, actor_user_id: actorId, action: 'approval.request',
        resource_type: 'approval', resource_id: saved.id,
        metadata: { resource_type: dto.resource_type, resource_id: dto.resource_id, amount: metadata.amount },
      });
      const notification = await this.notificationService.stageWorkspaceNotification(manager, orgId, {
        type: 'approval_required', title: 'Approval required',
        body: `${dto.resource_type} ${dto.resource_id.slice(0, 8)} is awaiting ${dto.approver_user_id ? 'your decision' : 'review'}.`,
        priority: saved.priority === 'high' ? 'high' : 'normal',
        metadata: { approval_id: saved.id, resource_type: dto.resource_type, resource_id: dto.resource_id, action: '/workspace/approvals' },
      }, { userId: dto.approver_user_id });
      return { saved, notification };
    });
    await this.notificationService.publishStaged([result.notification]);
    return result.saved;
  }

  private async buildApprovalResourceMetadata(
    orgId: string,
    resourceType: string,
    resourceId: string,
  ): Promise<Record<string, any>> {
    if (resourceType === 'quote') {
      const quote = await this.getQuoteDetails(orgId, resourceId).catch(
        () => null,
      );
      if (!quote) return {};
      return {
        amount: Number(quote.total_amount || 0),
        currency: quote.currency,
        quote_request_id: quote.quote_request_id,
      };
    }
    if (resourceType === 'purchase_order' || resourceType === 'po') {
      const po = await this.getPoDetails(orgId, resourceId).catch(() => null);
      if (!po) return {};
      return {
        amount: Number(po.total_amount || 0),
        currency: po.currency,
        po_number: po.po_number,
        supplier_name: po.supplier_name,
      };
    }
    return {};
  }

  async decideApproval(
    orgId: string,
    approvalId: string,
    dto: DecideApprovalDto,
    actorId?: string,
  ): Promise<Approval> {
    if (!['approved', 'rejected'].includes(dto.status)) {
      throw new BadRequestException(
        'Decision must be either "approved" or "rejected"',
      );
    }

    const approval = await this.approvalRepo.findOne({
      where: { id: approvalId, organization_id: orgId },
    });
    if (!approval) throw new NotFoundException('Approval not found');
    if (!isOpenApproval(approval.status)) return approval;
    if (approval.resource_type === 'purchase_order' || approval.resource_type === 'po') {
      let policy: ApprovalPolicy | null = null;
      if (approval.policy_id) {
        policy = await this.approvalPolicyRepo.findOne({ where: { id: approval.policy_id, organization_id: orgId } });
        if (!policy) throw new ConflictException('Approval policy is unavailable');
      } else {
        const siblings = await this.approvalRepo.find({ where: {
          organization_id: orgId, resource_id: approval.resource_id, resource_type: In(['purchase_order', 'po']),
        } });
        if (siblings.some(row => row.id !== approval.id && row.policy_id)) {
          throw new ConflictException('Use the purchase order’s policy-linked approval');
        }
        const po = await this.poRepo.findOne({ where: { id: approval.resource_id, organization_id: orgId } });
        if (!po) throw new NotFoundException('Purchase order not found');
        const policies = await this.getApprovalPolicies(orgId);
        policy = policies.filter(p => (!p.rules?.currency || p.rules.currency.toUpperCase() === (po.currency || 'INR').toUpperCase()) &&
          Number(po.total_amount) >= Number(p.rules?.min_amount ?? 0) && Number(po.total_amount) <= Number(p.rules?.max_amount ?? Infinity))
          .sort((a, b) => Number(b.rules?.required_approvers ?? 1) - Number(a.rules?.required_approvers ?? 1))[0] || null;
      }
      const required = Math.max(Number(approval.metadata?.required_approvers ?? 1), Number(policy?.rules?.required_approvers ?? 1));
      if (![1, 2].includes(required)) throw new ConflictException('Unsupported approval policy');
      return this.decidePurchaseOrderApproval(orgId, approvalId, dto, required as 1 | 2, actorId);
    }
    if (!isOpenApproval(approval.status)) {
      // Idempotent: a repeated decision must not re-run side effects such as
      // resetting a rejected PO back to pending_acknowledgement.
      return approval;
    }

    approval.status = dto.status;
    approval.approver_user_id = actorId || approval.approver_user_id;
    approval.comment = dto.comment || approval.comment;
    approval.decided_at = new Date();

    const saved = await this.approvalRepo.save(approval);

    await this.audit(
      orgId,
      actorId,
      `approval.${dto.status}`,
      'approval',
      approvalId,
      {
        decision: dto.status,
        comment: dto.comment,
      },
    );

    // Sync status of the related resource
    if (dto.status === 'approved') {
      if (
        approval.resource_type === 'purchase_order' ||
        approval.resource_type === 'po'
      ) {
        const po = await this.poRepo.findOne({
          where: { id: approval.resource_id, organization_id: orgId },
        });
        if (po) {
          // An approval can be filed after the order already left the approval
          // stage (for example a PO created without a matching policy). Keep
          // the decision on record but never regress the order; only refuse
          // terminal states.
          const alreadyReleased = [
            'pending_acknowledgement',
            'acknowledged',
            'in_transit',
            'received',
            'closed',
          ].includes(po.status);
          if (!alreadyReleased) {
            // Approving an old approval must not revive a cancelled or already
            // fulfilled purchase order.
            if (
              !(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes(
                'pending_acknowledgement',
              )
            ) {
              throw new BadRequestException(
                `Cannot approve a purchase order in status '${po.status}'`,
              );
            }
            po.status = 'pending_acknowledgement';
            await this.poRepo.save(po);

            // Now send notification to the supplier
            const supplier = await this.supplierProfileRepo.findOne({
              where: { id: po.supplier_id },
            });
            if (supplier?.org_id) {
              await this.notificationService.broadcast(supplier.org_id, {
                type: 'po_received',
                title: 'Purchase order received',
                body: `${po.po_number} has been approved internally and is awaiting acknowledgement.`,
                priority: 'high',
                metadata: {
                  po_id: po.id,
                  buyer_org_id: orgId,
                  action: '/workspace/orders',
                },
              });
            }
          }
        }
      } else if (approval.resource_type === 'quote') {
        const quote = await this.quoteRepo.findOne({
          where: { id: approval.resource_id },
          relations: ['quote_request'],
        });
        if (quote) {
          let buyerOrgId = quote.quote_request?.organization_id;
          if (!buyerOrgId && quote.inquiry_id) {
            const inquiry = await this.inquiryRepo.findOne({
              where: { id: quote.inquiry_id },
            });
            buyerOrgId = inquiry?.buyer_org_id;
          }
          if (buyerOrgId === orgId) {
            await this.acceptQuote(orgId, quote.id, actorId);
          }
        }
      }
    } else if (dto.status === 'rejected') {
      if (
        approval.resource_type === 'purchase_order' ||
        approval.resource_type === 'po'
      ) {
        const po = await this.poRepo.findOne({
          where: { id: approval.resource_id, organization_id: orgId },
        });
        if (po) {
          // Mirror the approve branch: a stale pending approval must never
          // regress an order that already left the approval stage, and
          // terminal states stay terminal.
          const alreadyReleased = [
            'pending_acknowledgement',
            'acknowledged',
            'in_transit',
            'received',
            'closed',
          ].includes(po.status);
          if (!alreadyReleased) {
            if (
              !(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes(
                'rejected',
              )
            ) {
              throw new BadRequestException(
                `Cannot reject a purchase order in status '${po.status}'`,
              );
            }
            po.status = 'rejected';
            po.rejection_reason =
              dto.comment || 'Rejected by approval workflow';
            await this.poRepo.save(po);
          }
        }
      } else if (approval.resource_type === 'quote') {
        const quote = await this.quoteRepo.findOne({
          where: { id: approval.resource_id },
          relations: ['quote_request'],
        });
        if (quote) {
          let buyerOrgId = quote.quote_request?.organization_id;
          if (!buyerOrgId && quote.inquiry_id) {
            const inquiry = await this.inquiryRepo.findOne({
              where: { id: quote.inquiry_id },
            });
            buyerOrgId = inquiry?.buyer_org_id;
          }
          if (buyerOrgId === orgId) {
            await this.rejectQuote(orgId, quote.id, dto.comment, actorId);
          }
        }
      }
    }

    return saved;
  }

  private async decidePurchaseOrderApproval(orgId: string, id: string, dto: DecideApprovalDto, required: 1 | 2, actorId?: string): Promise<Approval> {
    if (!actorId) throw new ForbiddenException('An authenticated approver is required');
    const result = await this.dataSource.transaction(async manager => {
      const approvals = manager.getRepository(Approval);
      const lock = this.dataSource.options.type === 'postgres' ? { mode: 'pessimistic_write' as const } : undefined;
      const approval = await approvals.findOne({ where: { id, organization_id: orgId }, ...(lock ? { lock } : {}) });
      if (!approval) throw new NotFoundException('Approval not found');
      if (!isOpenApproval(approval.status)) return { approval, staged: [] as StagedNotifications[] };
      if (approval.requested_by_user_id === actorId) throw new ForbiddenException('Requesters cannot approve their own purchase orders');
      const votes: Array<{ user_id: string; at: string; comment?: string }> = Array.isArray(approval.metadata?.approval_votes)
        ? approval.metadata.approval_votes : [];
      if (votes.some(vote => vote.user_id === actorId)) throw new ConflictException('Your approval has already been recorded');
      const staged: StagedNotifications[] = [];
      const metadata = { ...(approval.metadata || {}), required_approvers: required };
      if (dto.status === 'approved') votes.push({ user_id: actorId, at: new Date().toISOString(), comment: dto.comment });
      approval.metadata = { ...metadata, approval_votes: votes };
      if (dto.status === 'rejected' || votes.length >= required) {
        const orders = manager.getRepository(PurchaseOrder);
        const po = await orders.findOne({ where: { id: approval.resource_id, organization_id: orgId }, ...(lock ? { lock } : {}) });
        if (!po) throw new NotFoundException('Purchase order not found');
        const next = dto.status === 'approved' ? 'pending_acknowledgement' : 'rejected';
        if (!(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes(next)) {
          throw new ConflictException(`Cannot decide a purchase order in status '${po.status}'`);
        }
        po.status = next;
        if (dto.status === 'rejected') po.rejection_reason = dto.comment || 'Rejected by approval workflow';
        await orders.save(po);
        approval.status = dto.status;
        approval.approver_user_id = actorId;
        approval.decided_at = new Date();
        approval.comment = dto.comment || approval.comment;
        if (dto.status === 'approved') {
          const supplier = await manager.getRepository(SupplierProfile).findOne({ where: { id: po.supplier_id } });
          if (supplier?.org_id) staged.push(await this.notificationService.stageWorkspaceNotification(manager, supplier.org_id, {
            type: 'po_received', title: 'Purchase order received',
            body: `${po.po_number} has been approved internally and is awaiting acknowledgement.`, priority: 'high',
            metadata: { po_id: po.id, buyer_org_id: orgId, action: '/workspace/orders' },
          }));
        }
      }
      const saved = await approvals.save(approval);
      await manager.getRepository(AuditLog).save({ organization_id: orgId, actor_user_id: actorId,
        action: dto.status === 'approved' && required === 2 ? 'approval.vote' : 'approval.' + dto.status, resource_type: 'approval', resource_id: id,
        metadata: { decision: dto.status, comment: dto.comment, votes: votes.length, required_approvers: required } });
      return { approval: saved, staged };
    });
    await this.notificationService.publishStaged(result.staged);
    return result.approval;
  }

  async listApprovals(orgId: string, status?: string): Promise<Approval[]> {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    const approvals = await this.approvalRepo.find({ where, order: { created_at: 'DESC' } });
    const requesterIds = [...new Set(approvals.map(approval => approval.requested_by_user_id).filter(Boolean))];
    if (!requesterIds.length) return approvals;
    const users = await this.dataSource.getRepository(User).find({
      where: { organization_id: orgId, id: In(requesterIds) },
      select: { id: true, first_name: true, last_name: true },
    });
    const names = new Map(users.map(user => [user.id, [user.first_name, user.last_name].filter(Boolean).join(' ').trim()]));
    return approvals.map(approval => ({ ...approval, requested_by_name: names.get(approval.requested_by_user_id) || undefined }));
  }

  // Approval Policies
  async createApprovalPolicy(
    orgId: string,
    data: any,
    actorId?: string,
  ): Promise<ApprovalPolicy> {
    requireFields(data, ['name']);
    const name = requireString(data.name, 'name', { min: 1, max: 200 });
    if (
      data.rules !== undefined &&
      (typeof data.rules !== 'object' || Array.isArray(data.rules))
    ) {
      throw new BadRequestException('rules must be an object');
    }
    const rules = data.rules || {};
    const min = Number(rules.min_amount ?? 0);
    const max = rules.max_amount == null ? undefined : Number(rules.max_amount);
    const currency = rules.currency ? String(rules.currency).toUpperCase() : undefined;
    if (!Number.isFinite(min) || min < 0 ||
      (max !== undefined && (!Number.isFinite(max) || max < min)) ||
      (currency !== undefined && !/^[A-Z]{3}$/.test(currency))) {
      throw new BadRequestException('Invalid approval amount range or currency');
    }
    if (rules.required_approvers != null && ![1, 2].includes(Number(rules.required_approvers))) {
      throw new BadRequestException('Approval policies require one or two approvers');
    }
    if (Object.keys(rules).some(key => !['min_amount', 'max_amount', 'currency', 'required_approvers'].includes(key))) {
      throw new BadRequestException('Unsupported approval policy rule');
    }
    const policy = this.approvalPolicyRepo.create({
      name,
      description: typeof data.description === 'string' ? data.description : undefined,
      organization_id: orgId,
      rules: { min_amount: min, max_amount: max, currency, required_approvers: Number(rules.required_approvers ?? 1) },
      is_active: true,
    });
    const saved = (await this.approvalPolicyRepo.save(
      policy,
    )) as unknown as ApprovalPolicy;

    await this.audit(
      orgId,
      actorId,
      'approval_policy.create',
      'approval_policy',
      saved.id,
      data,
    );
    return saved;
  }

  async getApprovalPolicies(orgId: string): Promise<ApprovalPolicy[]> {
    return this.approvalPolicyRepo.find({
      where: { organization_id: orgId, is_active: true },
    });
  }

  async deactivateApprovalPolicy(orgId: string, id: string, actorId?: string) {
    const policy = await this.approvalPolicyRepo.findOne({ where: { id, organization_id: orgId } });
    if (!policy) throw new NotFoundException('Approval policy not found');
    if (!policy.is_active) return policy;
    policy.is_active = false;
    const saved = await this.approvalPolicyRepo.save(policy);
    await this.audit(orgId, actorId, 'approval_policy.deactivate', 'approval_policy', id, {});
    return saved;
  }

  // ============================================================
  // Purchase Order Operations
  // ============================================================

  async createPoFromQuote(
    orgId: string,
    dto: CreatePoFromQuoteDto,
    actorId?: string,
  ): Promise<PurchaseOrder> {
    if (!dto?.quote_id || typeof dto.quote_id !== 'string') {
      throw new BadRequestException('quote_id is required');
    }
    requireUuid(dto.quote_id, 'quote_id');
    // Only these fields are supplied by the buyer. Workflow state, ownership,
    // release balances and nested order items are always derived by the server.
    const input: CreatePoFromQuoteDto = { quote_id: dto.quote_id };
    for (const [key, max] of [
      ['po_number', 100], ['payment_terms', 100], ['incoterms', 50],
      ['shipping_method', 100], ['notes', 10000],
    ] as const) {
      if (dto[key] != null) input[key] = requireString(dto[key], key, { min: 1, max });
    }
    if (dto.delivery_date != null) {
      optionalDate(dto.delivery_date, 'delivery_date');
      input.delivery_date = dto.delivery_date;
    }
    for (const key of ['shipping_address', 'billing_address'] as const) {
      const address = dto[key];
      if (address == null) continue;
      if (typeof address !== 'object' || Array.isArray(address)) throw new BadRequestException(`Invalid ${key}`);
      const clean: Record<string, string | undefined> = {};
      for (const field of ['address_line_1', 'address_line_2', 'city', 'state', 'country', 'pin_code']) {
        if (address[field] != null) clean[field] = requireString(address[field], `${key}.${field}`, { min: 1, max: 300 });
      }
      input[key] = clean;
    }
    const quote = await this.quoteRepo.findOne({
      where: { id: dto.quote_id },
      relations: ['line_items', 'quote_request'],
    });
    if (!quote) throw new NotFoundException('Quote not found');
    let accessible = false;
    if (quote.quote_request) {
      accessible = quote.quote_request.organization_id === orgId;
    } else if (quote.inquiry_id) {
      const inquiry = await this.inquiryRepo.findOne({
        where: { id: quote.inquiry_id },
      });
      accessible = inquiry?.buyer_org_id === orgId;
    }
    if (!accessible) {
      throw new NotFoundException('Quote not accessible for this organization');
    }
    if (
      !['accepted', 'submitted', 'pending', 'under_review'].includes(
        quote.status,
      )
    ) {
      throw new BadRequestException(
        `Cannot create PO from quote in status: ${quote.status}`,
      );
    }
    if (quote.status !== 'accepted') {
      throw new BadRequestException(
        'Quote must be accepted before creating a purchase order',
      );
    }

    const existingPo = await this.poRepo.findOne({
      where: { quote_id: quote.id, organization_id: orgId },
      relations: ['order_items'],
    });
    if (existingPo) return existingPo;

    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: quote.supplier_profile_id },
    });

    // Derive the subtotal from persisted line items. `total_amount` is kept as
    // the line subtotal by convention, but using the line items keeps legacy
    // rows (which may have had charges folded in) correct.
    const lineSubtotal = (quote.line_items || []).reduce(
      (sum, item) =>
        sum +
        Number(
          item.total_price ??
            Number(item.quantity || 0) * Number(item.unit_price || 0),
        ),
      0,
    );
    const subtotal =
      lineSubtotal > 0 ? lineSubtotal : Number(quote.total_amount) || 0;
    const shippingCost = Number(quote.shipping_cost) || 0;
    const taxAmount = Number(quote.tax_amount) || 0;
    const discounts = Number(quote.discounts) || 0;
    const calculatedTotal = subtotal + shippingCost + taxAmount - discounts;
    if (!Number.isFinite(calculatedTotal) || calculatedTotal < 0) {
      throw new BadRequestException(
        'Purchase order total cannot be negative; check the quote discounts',
      );
    }

    // Check if any active approval policies apply to this PO value. The
    // threshold must use the full payable amount (incl. shipping/tax), not
    // just the line-item subtotal.
    let requiresApproval = false;
    let matchingPolicy: ApprovalPolicy | null = null;
    {
      const policies = await this.getApprovalPolicies(orgId);
      for (const policy of policies) {
        const rules = policy.rules;
        if (rules?.currency && rules.currency.toUpperCase() !== (quote.currency || 'INR').toUpperCase()) continue;
        const min = Number(rules?.min_amount ?? 0);
        const max = Number(rules?.max_amount ?? Infinity);
        if (calculatedTotal >= min && calculatedTotal <= max) {
          if (![1, 2].includes(Number(rules?.required_approvers ?? 1))) {
            throw new ConflictException('This approval policy requires an unsupported number of approvers');
          }
          requiresApproval = true;
          if (!matchingPolicy || Number(rules?.required_approvers ?? 1) > Number(matchingPolicy.rules?.required_approvers ?? 1)) {
            matchingPolicy = policy;
          }
        }
      }
    }

    // The client controls neither branch: a matching policy always requires
    // approval, and an unmatched PO always starts pending supplier ack.
    const initialStatus = requiresApproval
      ? 'pending_approval'
      : 'pending_acknowledgement';

    const po = this.poRepo.create({
      ...input,
      organization_id: orgId,
      po_number: input.po_number || (await this.generatePoNumber(orgId)),
      quote_id: input.quote_id,
      status: initialStatus,
      total_amount: calculatedTotal,
      currency: quote.currency || 'INR',
      supplier_id: quote.supplier_profile_id,
      supplier_name: supplier?.company_name || quote.supplier_profile_id,
      tax_details: {
        subtotal,
        shipping_cost: shippingCost,
        tax_amount: taxAmount,
        discounts,
        gst_amount: taxAmount,
      },
      expected_delivery_date:
        input.delivery_date ||
        quote.quote_request?.expected_delivery ||
        quote.quote_request?.deadline ||
        null,
      // `create()` infers an array type from the `as any` literal above; the
      // entity type is what the collision-safe save below expects.
    } as any) as unknown as PurchaseOrder;

    // Deduplicate line items to prevent double insertion bugs
    const uniqueLineItems = Array.from(
      new Map(
        quote.line_items.map((item) => [item.id || item.component_name, item]),
      ).values(),
    );

    // Mapped items
    const items = uniqueLineItems.map((line: QuoteLineItem) =>
      this.orderItemRepo.create({
        bom_item_id: line.bom_item_id,
        component_name: line.component_name,
        quantity: line.quantity,
        unit_price: line.unit_price,
        total_price: Number(line.quantity || 0) * Number(line.unit_price || 0),
        lead_time_days: line.lead_time_days,
      }),
    );

    (po as any).order_items = items;
    let saved: PurchaseOrder | undefined;
    let created = false;
    let staged: StagedNotifications[] = [];
    let lastError: unknown;
    for (let attempt = 0; attempt < (input.po_number ? 1 : 5); attempt++) {
      if (attempt > 0)
        po.po_number = await this.generatePoNumber(orgId, attempt);
      try {
        staged = [];
        saved = await this.dataSource.transaction(async (manager) => {
          const { quote: lockedQuote } = await this.lockQuoteForDecision(
            manager,
            quote.id,
            orgId,
          );
          if (lockedQuote.status !== 'accepted') {
            throw new ConflictException('Quote is no longer accepted');
          }
          const orders = manager.getRepository(PurchaseOrder);
          const existing = await orders.findOne({
            where: { organization_id: orgId, quote_id: quote.id },
          });
          if (existing) return existing;
          const order = await orders.save(
            orders.create({
              ...po,
              id: undefined,
              order_items: items.map((item) => ({ ...item, id: undefined })),
            }),
          );
          if (requiresApproval && matchingPolicy) {
            await manager.getRepository(Approval).save({
              organization_id: orgId,
              resource_type: 'purchase_order',
              resource_id: order.id,
              requested_by_user_id: actorId,
              status: 'pending',
              priority: 'high',
              policy_id: matchingPolicy.id,
              comment: `Automated approval routing for PO ${order.po_number}`,
              metadata: {
                amount: Number(order.total_amount),
                currency: order.currency,
                po_number: order.po_number,
                supplier_name: order.supplier_name,
                required_approvers: Number(matchingPolicy.rules?.required_approvers ?? 1),
              },
            });
          }
          if (actorId)
            await manager.getRepository(AuditLog).save({
              organization_id: orgId,
              actor_user_id: actorId,
              action: 'po.create',
              resource_type: 'purchase_order',
              resource_id: order.id,
              metadata: {
                quote_id: quote.id,
                requires_approval: requiresApproval,
              },
            });
          if (requiresApproval && matchingPolicy) {
            staged.push(await this.notificationService.stageWorkspaceNotification(manager, orgId, {
              type: 'approval_required', title: 'Approval required',
              body: `${order.po_number} is awaiting management review.`, priority: 'high',
              metadata: { resource_type: 'purchase_order', resource_id: order.id, action: '/workspace/approvals' },
            }));
            staged.push(await this.notificationService.stageWorkspaceNotification(manager, orgId, {
              type: 'po_created', title: 'Purchase order awaiting approval',
              body: `${order.po_number} requires management approval before being dispatched.`, priority: 'high',
              metadata: { po_id: order.id, quote_id: quote.id, action: '/workspace/approvals' },
            }));
          } else {
            staged.push(await this.notificationService.stageWorkspaceNotification(manager, orgId, {
              type: 'po_created', title: 'Purchase order created',
              body: `${order.po_number} was created from accepted quote ${quote.id.slice(0, 8)}.`, priority: 'high',
              metadata: { po_id: order.id, quote_id: quote.id, action: '/workspace/orders' },
            }));
            if (supplier?.org_id) staged.push(await this.notificationService.stageWorkspaceNotification(manager, supplier.org_id, {
              type: 'po_received', title: 'Purchase order received',
              body: `${order.po_number} is awaiting supplier acknowledgement.`, priority: 'high',
              metadata: { po_id: order.id, buyer_org_id: orgId, action: '/workspace/orders' },
            }));
          }
          created = true;
          return order;
        });
        break;
      } catch (error) {
        lastError = error;
        created = false;
        if (!isUniqueViolation(error) || dto.po_number) throw error;
      }
    }
    if (!saved) throw lastError;
    if (!created) return this.getPoDetails(orgId, saved.id);

    await this.notificationService.publishStaged(staged);

    return this.getPoDetails(orgId, saved.id);
  }

  private async generatePoNumber(orgId: string, offset = 0): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-${orgId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    const latestPo = await this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.po_number LIKE :pattern', { pattern: `${prefix}-%` })
      .orderBy('po.po_number', 'DESC')
      .getOne();

    let nextNum = 1;
    if (latestPo) {
      const parts = latestPo.po_number.split('-');
      const lastPart = parts[parts.length - 1];
      const parsed = parseInt(lastPart, 10);
      if (!isNaN(parsed)) {
        nextNum = parsed + 1;
      }
    }
    // `offset` lets the caller move past a number another transaction already
    // claimed between this read and the insert.
    return `${prefix}-${String(nextNum + offset).padStart(5, '0')}`;
  }

  /**
   * Persist a PO whose `po_number` is unique.
   *
   * The number is derived from the current maximum, so two POs created at the
   * same moment could claim the same value and the second save failed with a
   * unique-violation 500. Retry with the next candidate number; a caller-supplied
   * number is never rewritten.
   */
  private async savePurchaseOrder(
    po: PurchaseOrder,
    orgId: string,
    providedNumber?: string,
  ): Promise<PurchaseOrder> {
    const attempts = providedNumber ? 1 : 5;
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (!providedNumber) {
        (po as any).po_number = await this.generatePoNumber(orgId, attempt);
      }
      try {
        return await this.poRepo.save(po);
      } catch (error) {
        lastError = error;
        if (providedNumber || !isUniqueViolation(error)) throw error;
        this.logger.warn(
          `PO number ${(po as any).po_number} was claimed concurrently, retrying (attempt ${attempt + 1}).`,
        );
      }
    }
    throw lastError;
  }

  async listPos(orgId: string): Promise<any[]> {
    // Buyers see the POs they issued; suppliers see the POs addressed to them.
    // The viewer marker lets the UI expose acknowledgement controls only to
    // the supplier side.
    const supplierProfile = await this.supplierProfileRepo.findOne({
      where: { org_id: orgId },
      select: ['id'],
    });
    const where: any[] = [{ organization_id: orgId }];
    if (supplierProfile?.id) {
      where.push({ supplier_id: supplierProfile.id });
    }

    const orders = await this.poRepo.find({
      where,
      relations: ['order_items'],
      order: { created_at: 'DESC' },
    });

    return orders.map((po) => ({
      ...po,
      viewer:
        po.organization_id === orgId
          ? 'buyer'
          : po.supplier_id === supplierProfile?.id
            ? 'supplier'
            : 'buyer',
    }));
  }

  async getPoDetails(
    orgId: string,
    poId: string,
    allowSupplierView = false,
  ): Promise<PurchaseOrder> {
    const where: any[] = [{ id: poId, organization_id: orgId }];
    if (allowSupplierView) {
      const supplierProfile = await this.supplierProfileRepo.findOne({
        where: { org_id: orgId },
        select: ['id'],
      });
      if (supplierProfile?.id) {
        where.push({ id: poId, supplier_id: supplierProfile.id });
      }
    }
    const po = await this.poRepo.findOne({
      where,
      relations: ['order_items'],
    });
    if (!po) throw new NotFoundException('Purchase order not found');
    return po;
  }

  async updatePo(
    orgId: string,
    poId: string,
    dto: UpdatePoDto,
    actorId?: string,
  ): Promise<PurchaseOrder> {
    const po = await this.getPoDetails(orgId, poId);
    if (dto.status !== undefined && dto.status !== po.status) {
      // Acknowledgement/rejection belong to the supplier flow, which checks
      // that the caller is the supplier. The buyer-facing update must not
      // impersonate it.
      if (['acknowledged', 'rejected'].includes(dto.status)) {
        throw new BadRequestException(
          'Purchase order acknowledgement is recorded by the supplier',
        );
      }
      if (po.status === 'pending_approval' && dto.status === 'pending_acknowledgement') {
        throw new ConflictException('Use the approval workflow to release this purchase order');
      }
      const allowedNext = this.ALLOWED_PO_TRANSITIONS[po.status] || [];
      if (!allowedNext.includes(dto.status)) {
        throw new BadRequestException(
          `Cannot change purchase order from '${po.status}' to '${dto.status}'`,
        );
      }
    }
    // Only mutable business fields; organisation, supplier and amounts are
    // controlled by their own flows.
    const allowed: Array<keyof PurchaseOrder> = [
      'status',
      'notes',
      'shipping_address',
      'billing_address',
      'expected_delivery_date',
    ];
    for (const key of allowed) {
      if (dto[key as keyof UpdatePoDto] !== undefined) {
        (po as any)[key] = dto[key as keyof UpdatePoDto];
      }
    }
    po.updated_at = new Date();
    const saved = await this.poRepo.save(po);

    await this.audit(orgId, actorId, 'po.update', 'purchase_order', poId, dto);
    return saved;
  }

  // ============================================================
  // Shipment Operations
  // ============================================================

  async createShipment(
    orgId: string,
    data: {
      purchase_order_id: string;
      carrier: string;
      tracking_number?: string;
      shipping_method: string;
      shipping_address: any;
      estimated_weight?: number;
      weight_unit?: string;
      shipping_cost?: number;
      currency?: string;
      expected_delivery_date?: Date;
      customs_info?: any;
    },
    actorId?: string,
  ): Promise<Shipment> {
    requireFields(data, [
      'purchase_order_id',
      'carrier',
      'shipping_method',
      'shipping_address',
    ]);
    requireUuid(data.purchase_order_id, 'purchase_order_id');
    // A shipment may only be created for a purchase order owned by the
    // caller's organisation.
    const po = await this.poRepo.findOne({
      where: { id: data.purchase_order_id, organization_id: orgId },
    });
    if (!po) throw new NotFoundException('Purchase order not found');
    // Shipments are only meaningful for approved, active purchase orders.
    // Blocking pre-approval and terminal states here closes the side door
    // around the approval workflow.
    if (
      [
        'draft',
        'pending_approval',
        'rejected',
        'cancelled',
        'closed',
        'received',
      ].includes(po.status)
    ) {
      throw new BadRequestException(
        `Cannot create a shipment for a purchase order in status '${po.status}'`,
      );
    }

    const shipment = this.shipmentRepo.create({
      ...data,
      organization_id: orgId,
      status: 'created',
    } as any);
    const saved = (await this.shipmentRepo.save(
      shipment,
    )) as unknown as Shipment;

    await this.audit(
      orgId,
      actorId,
      'shipment.create',
      'shipment',
      saved.id,
      data,
    );
    return saved;
  }

  async addShipmentItem(
    orgId: string,
    shipmentId: string,
    data: {
      order_item_id: string;
      component_name: string;
      quantity: number;
      unit_price: number;
      batch_number?: string;
    },
    actorId?: string,
  ): Promise<ShipmentItem> {
    // Verify the shipment belongs to the caller's organisation before
    // attaching items to it.
    const shipment = await this.shipmentRepo.findOne({
      where: { id: shipmentId, organization_id: orgId },
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    const quantity = Number(data.quantity) || 0;
    const unitPrice = Number(data.unit_price) || 0;
    const item = this.shipmentItemRepo.create({
      ...data,
      quantity,
      unit_price: unitPrice,
      total_amount: Math.round(quantity * unitPrice * 100) / 100,
      shipment_id: shipmentId,
    });
    const saved = await this.shipmentItemRepo.save(item);
    if (actorId) {
      await this.audit(
        orgId,
        actorId,
        'shipment.item.create',
        'shipment_item',
        saved.id,
        { shipment_id: shipmentId },
      );
    }
    return saved;
  }

  async getShipments(orgId: string, poId?: string): Promise<Shipment[]> {
    const where: any = { organization_id: orgId };
    if (poId) where.purchase_order_id = poId;
    return this.shipmentRepo.find({
      where,
      order: { created_at: 'DESC' },
    });
  }

  // ============================================================
  // Delivery Operations
  // ============================================================

  async recordDelivery(
    orgId: string,
    data: {
      shipment_id: string;
      purchase_order_id: string;
      items_received: any[];
      notes?: string;
      quality_inspection?: any;
      received_by?: string;
    },
    actorId?: string,
  ): Promise<Delivery> {
    return this.dataSource.transaction(async (manager) => {
      const shipment = await manager
        .getRepository(Shipment)
        .findOne({ where: { id: data.shipment_id, organization_id: orgId } });
      if (!shipment) throw new NotFoundException('Shipment not found');
      const poRepo = manager.getRepository(PurchaseOrder);
      const po = await poRepo.findOne({
        where: { id: data.purchase_order_id, organization_id: orgId },
        ...(this.dataSource.options.type === 'postgres'
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });
      if (!po) throw new NotFoundException('Purchase order not found');
      if (shipment.purchase_order_id !== po.id)
        throw new BadRequestException(
          'Shipment does not belong to the supplied purchase order',
        );
      if (!(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes('received'))
        throw new BadRequestException(
          `Cannot record a delivery for a purchase order in status '${po.status}'`,
        );
      const incoming = await manager.getRepository(InboundPlan).count({
        where: {
          purchase_order_id: po.id,
          status: In(OPEN_INBOUND_STATUSES),
        },
      });
      if (incoming)
        throw new ConflictException(
          'Use Inbound Receiving to receive this purchase order while incoming commitments are open',
        );
      const deliveryRepo = manager.getRepository(Delivery);
      const saved = await deliveryRepo.save(
        deliveryRepo.create({
          ...data,
          status: 'received',
          received_at: new Date().toISOString().slice(0, 10),
        }),
      );
      po.status = 'received';
      po.actual_delivery_date = po.actual_delivery_date || new Date();
      await poRepo.save(po);
      await manager.getRepository(AuditLog).save({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'delivery.record',
        resource_type: 'delivery',
        resource_id: saved.id,
        metadata: data,
      });
      return saved;
    });
  }

  // ============================================================
  // Budget & Cost Center
  // ============================================================

  async createBudget(
    orgId: string,
    data: {
      name: string;
      total_amount: number;
      start_date: string;
      end_date: string;
      cost_center_id?: string;
      status?: string;
    },
    actorId?: string,
  ): Promise<Budget> {
    requireFields(data, ['name', 'total_amount', 'start_date', 'end_date']);
    const name = requireString(data.name, 'name', { min: 1, max: 300 });
    const totalAmount = requireNumber(data.total_amount, 'total_amount', {
      min: 0,
      required: true,
    });
    const startDate = new Date(data.start_date);
    const endDate = new Date(data.end_date);
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime())
    ) {
      throw new BadRequestException(
        'start_date and end_date must be valid dates',
      );
    }
    if (endDate < startDate) {
      throw new BadRequestException(
        'end_date cannot be earlier than start_date',
      );
    }
    if (data.cost_center_id) {
      requireUuid(data.cost_center_id, 'cost_center_id');
      const costCenter = await this.costCenterRepo.findOne({
        where: { id: data.cost_center_id, organization_id: orgId },
      });
      if (!costCenter) {
        throw new BadRequestException(
          'cost_center_id does not belong to this organization',
        );
      }
    }
    const budget = this.budgetRepo.create({
      ...data,
      name,
      total_amount: totalAmount,
      start_date: startDate.toISOString().slice(0, 10),
      end_date: endDate.toISOString().slice(0, 10),
      organization_id: orgId,
      spent_amount: 0,
    });
    const saved = await this.budgetRepo.save(budget);

    await this.audit(orgId, actorId, 'budget.create', 'budget', saved.id, data);
    return saved;
  }

  // ============================================================
  // Supplier Operations
  // ============================================================

  /**
   * Every organisation that sells can own exactly one supplier profile.
   * Create a minimal one from the organisation record when it is missing.
   */
  private async ensureSupplierProfile(orgId: string): Promise<SupplierProfile> {
    const existing = await this.supplierProfileRepo.findOne({
      where: { org_id: orgId },
    });
    if (existing) return existing;

    const org = await this.organizationRepo.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organization not found');

    const profile = this.supplierProfileRepo.create({
      org_id: orgId,
      company_name: org.name,
      description: (org as any).description || null,
      country: org.country || null,
      state: org.state || null,
      city: org.city || null,
      verification_status: 'unverified',
    });
    return this.supplierProfileRepo.save(profile);
  }

  async getSupplierProfile(orgId: string): Promise<SupplierProfile> {
    return this.ensureSupplierProfile(orgId);
  }

  async upsertSupplierProfile(
    orgId: string,
    data: Record<string, any>,
    actorId?: string,
  ): Promise<SupplierProfile> {
    const profile = await this.ensureSupplierProfile(orgId);

    const allowed: Array<keyof SupplierProfile> = [
      'description',
      'company_name',
      'region',
      'country',
      'state',
      'city',
      'capabilities',
      'main_products',
      'certifications',
      'payment_methods',
      'shipping_methods',
      'social_links',
      'company_website',
      'business_hours',
      'languages_spoken',
      'trade_references',
      'export_markets',
      'years_in_business',
      'annual_revenue',
      'employee_count',
      'factory_info',
      'quality_control',
    ];
    for (const key of allowed) {
      if (data[key] !== undefined) (profile as any)[key] = data[key];
    }
    const saved = await this.supplierProfileRepo.save(profile);
    await this.audit(
      orgId,
      actorId,
      'supplier_profile.upsert',
      'supplier',
      saved.id,
      { fields: Object.keys(data) },
    );
    return saved;
  }

  async listSuppliers(orgId: string): Promise<SupplierProfile[]> {
    // Private procurement must offer the same supplier population as public
    // discovery: no personal, suspended or deactivated organisations. Without
    // the join, the inquiry composer could target accounts that have no public
    // company profile at all.
    return this.supplierProfileRepo
      .createQueryBuilder('supplier')
      .innerJoin(Organization, 'org', 'CAST(org.id AS TEXT) = supplier.org_id')
      .where('supplier.org_id != :orgId', { orgId })
      .andWhere('org.is_active = true')
      .andWhere("(org.type IS NULL OR LOWER(org.type) != 'personal')")
      .andWhere(
        `(org.status IS NULL OR LOWER(org.status) NOT IN ('personal', 'suspended', 'blocked', 'deactivated', 'deleted'))`,
      )
      .andWhere(
        '(supplier.is_blacklisted = :blocked OR supplier.is_blacklisted IS NULL)',
        {
          blocked: false,
        },
      )
      .andWhere(
        `NOT EXISTS (
          SELECT 1 FROM procurement_supplier_blacklists b
          WHERE b.supplier_profile_id = supplier.id
            AND b.organization_id = :orgId
        )`,
        { orgId },
      )
      .orderBy('supplier.trust_score', 'DESC')
      .addOrderBy('supplier.created_at', 'DESC')
      .take(500)
      .getMany();
  }

  // ============================================================
  // Budget Enforcement
  // ============================================================

  async listBudgets(orgId: string): Promise<Budget[]> {
    return this.budgetRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getBudget(orgId: string, id: string): Promise<Budget> {
    const b = await this.budgetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!b) throw new NotFoundException('Budget not found');
    return b;
  }

  async updateBudget(
    orgId: string,
    id: string,
    dto: Partial<Budget>,
    actorId?: string,
  ): Promise<Budget> {
    const b = await this.getBudget(orgId, id);
    const allowed: Array<keyof Budget> = [
      'name',
      'total_amount',
      'cost_center_id',
      'start_date',
      'end_date',
      'status',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (b as any)[key] = dto[key];
    }
    const saved = await this.budgetRepo.save(b);
    await this.audit(orgId, actorId, 'budget.update', 'budget', id, dto);
    return saved;
  }

  async checkBudgetAvailability(
    orgId: string,
    amount: number,
    costCenterId?: string,
  ): Promise<{
    available: boolean;
    budget?: Budget;
    remaining?: number;
    overspend?: number;
    message: string;
  }> {
    const where: any = { organization_id: orgId, status: 'active' };
    if (costCenterId) where.cost_center_id = costCenterId;
    const budgets = await this.budgetRepo.find({ where });
    const now = new Date();
    for (const b of budgets) {
      const start = new Date(b.start_date);
      const end = new Date(b.end_date);
      if (now < start || now > end) continue;
      const remaining = Number(b.total_amount) - Number(b.spent_amount);
      if (remaining >= amount) {
        return {
          available: true,
          budget: b,
          remaining,
          message: `Within budget "${b.name}" with ${remaining - amount} remaining`,
        };
      }
    }
    return {
      available: false,
      message: 'No active budget with sufficient funds for this spend',
    };
  }

  async recordBudgetSpend(
    orgId: string,
    budgetId: string,
    amount: number,
    actorId?: string,
  ): Promise<Budget> {
    const b = await this.getBudget(orgId, budgetId);
    b.spent_amount = Number(b.spent_amount) + amount;
    if (Number(b.spent_amount) >= Number(b.total_amount)) b.status = 'exceeded';
    else if (Number(b.spent_amount) >= Number(b.total_amount) * 0.9)
      b.status = 'near_limit';
    const saved = await this.budgetRepo.save(b);
    await this.audit(orgId, actorId, 'budget.spend', 'budget', budgetId, {
      amount,
    });
    return saved;
  }

  // ============================================================
  // Cost Center Operations
  // ============================================================

  async createCostCenter(
    orgId: string,
    data: {
      name: string;
      code: string;
      description?: string;
      manager_user_id?: string;
    },
    actorId?: string,
  ): Promise<CostCenter> {
    requireFields(data, ['name', 'code']);
    const name = requireString(data.name, 'name', { min: 1, max: 200 });
    const code = requireString(data.code, 'code', { min: 1, max: 100 });
    const cc = this.costCenterRepo.create({
      ...data,
      name,
      code,
      organization_id: orgId,
    });
    const saved = await this.costCenterRepo.save(cc);
    await this.audit(
      orgId,
      actorId,
      'cost_center.create',
      'cost_center',
      saved.id,
      data,
    );
    return saved;
  }

  async listCostCenters(orgId: string): Promise<CostCenter[]> {
    return this.costCenterRepo.find({ where: { organization_id: orgId } });
  }

  // ============================================================
  // Blanket POs / Standing Contracts
  // ============================================================

  async createBlanketPo(
    orgId: string,
    data: {
      quote_id: string;
      po_number?: string;
      valid_from: Date;
      valid_until: Date;
      total_committed_value: number;
      min_release_value?: number;
      max_release_value?: number;
      auto_release?: boolean;
      payment_terms?: string;
      notes?: string;
    },
    actorId?: string,
  ): Promise<PurchaseOrder> {
    requireFields(data, [
      'quote_id',
      'valid_from',
      'valid_until',
      'total_committed_value',
    ]);
    requireUuid(data.quote_id, 'quote_id');
    const validFrom = requireDate(data.valid_from, 'valid_from');
    const validUntil = requireDate(data.valid_until, 'valid_until');
    if (validUntil <= validFrom) {
      throw new BadRequestException('valid_until must be after valid_from');
    }
    const committedValue = requireNumber(
      data.total_committed_value,
      'total_committed_value',
      { min: 0.01, required: true },
    );
    requireNumber(data.min_release_value, 'min_release_value', { min: 0 });
    requireNumber(data.max_release_value, 'max_release_value', { min: 0 });
    if (
      data.min_release_value !== undefined &&
      data.max_release_value !== undefined &&
      Number(data.min_release_value) > Number(data.max_release_value)
    ) {
      throw new BadRequestException(
        'min_release_value cannot exceed max_release_value',
      );
    }
    const quote = await this.quoteRepo.findOne({
      where: { id: data.quote_id },
      relations: ['quote_request'],
    });
    if (!quote) throw new NotFoundException('Quote not found');
    const quoteBuyerOrg =
      quote.quote_request?.organization_id ||
      (quote.inquiry_id
        ? (
            await this.inquiryRepo.findOne({
              where: { id: quote.inquiry_id },
            })
          )?.buyer_org_id
        : undefined);
    if (quoteBuyerOrg !== orgId) {
      throw new NotFoundException('Quote not found');
    }
    const supplier = quote.supplier_profile_id
      ? await this.supplierProfileRepo.findOne({
          where: { id: quote.supplier_profile_id },
        })
      : null;
    const po = this.poRepo.create({
      organization_id: orgId,
      quote_id: data.quote_id,
      // The supplier must be able to see the contract it is committed to.
      supplier_id: quote.supplier_profile_id,
      supplier_name: supplier?.company_name || quote.supplier_profile_id,
      currency: quote.currency || 'INR',
      status: 'open',
      po_type: 'blanket',
      po_number: data.po_number || `BLK-${Date.now()}`,
      total_amount: committedValue,
      committed_value: committedValue,
      consumed_value: 0,
      released_amount: 0,
      valid_from: validFrom,
      valid_until: validUntil,
      min_release_value: data.min_release_value,
      max_release_value: data.max_release_value,
      auto_release: data.auto_release ?? false,
      payment_terms: data.payment_terms,
      notes: data.notes,
    } as any);
    const saved = (await this.poRepo.save(po)) as unknown as PurchaseOrder;
    await this.audit(
      orgId,
      actorId,
      'po.blanket.create',
      'purchase_order',
      saved.id,
      data,
    );
    return saved;
  }

  async releaseFromBlanket(
    orgId: string,
    blanketPoId: string,
    data: { release_amount: number; line_items: any[]; notes?: string },
    actorId?: string,
  ): Promise<{ release_po: PurchaseOrder; remaining_committed: number }> {
    const releaseAmount = Number(data.release_amount);
    if (!Number.isFinite(releaseAmount) || releaseAmount <= 0) {
      throw new BadRequestException('release_amount must be a positive number');
    }
    // Serialize releases against the same blanket PO: without a row lock two
    // concurrent releases could over-consume the committed value, and a
    // negative or NaN amount used to corrupt consumed_value permanently.
    const useLock = this.dataSource.options.type === 'postgres';
    return await this.dataSource.transaction(async (manager) => {
      const poRepo = manager.getRepository(PurchaseOrder);
      const itemRepo = manager.getRepository(OrderItem);
      const blanket = await poRepo.findOne({
        where: { id: blanketPoId, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!blanket) throw new NotFoundException('Blanket PO not found');
      if (blanket.po_type !== 'blanket')
        throw new BadRequestException(
          'Parent purchase order is not a blanket PO',
        );
      if (blanket.status !== 'open')
        throw new BadRequestException('Blanket PO is not open');
      if (blanket.valid_until && new Date(blanket.valid_until) < new Date()) {
        throw new BadRequestException('Blanket PO has expired');
      }
      const remaining =
        Number(blanket.committed_value) - Number(blanket.consumed_value);
      if (releaseAmount > remaining)
        throw new BadRequestException(
          `Release amount ${releaseAmount} exceeds remaining committed value ${remaining}`,
        );
      if (
        blanket.min_release_value &&
        releaseAmount < Number(blanket.min_release_value)
      ) {
        throw new BadRequestException(
          `Release amount must be at least ${blanket.min_release_value}`,
        );
      }
      if (
        blanket.max_release_value &&
        releaseAmount > Number(blanket.max_release_value)
      ) {
        throw new BadRequestException(
          `Release amount must not exceed ${blanket.max_release_value}`,
        );
      }
      // `line_items` is not a column on PurchaseOrder — persist real OrderItem
      // rows through the relation, otherwise every release PO arrives empty
      // and the downstream 3-way match has nothing to match against.
      const items = (Array.isArray(data.line_items) ? data.line_items : []).map(
        (line: any) =>
          itemRepo.create({
            bom_item_id: line.bom_item_id,
            component_name: line.component_name,
            quantity: Number(line.quantity || 0),
            unit_price: Number(line.unit_price || 0),
            total_price:
              Number(line.quantity || 0) * Number(line.unit_price || 0),
            lead_time_days: line.lead_time_days,
          }),
      );
      const releasePo = poRepo.create({
        organization_id: orgId,
        status: 'released',
        po_type: 'release',
        po_number: `REL-${blanket.po_number}-${Date.now()}`,
        parent_po_id: blanket.id,
        supplier_id: blanket.supplier_id,
        supplier_name: blanket.supplier_name,
        total_amount: releaseAmount,
        currency: blanket.currency,
        payment_terms: blanket.payment_terms,
        notes: data.notes,
      } as any);
      (releasePo as any).order_items = items;
      const savedRelease = (await poRepo.save(
        releasePo,
      )) as unknown as PurchaseOrder;
      blanket.consumed_value = Number(blanket.consumed_value) + releaseAmount;
      if (Number(blanket.consumed_value) >= Number(blanket.committed_value))
        blanket.status = 'closed';
      await poRepo.save(blanket);
      await this.audit(
        orgId,
        actorId,
        'po.blanket.release',
        'purchase_order',
        savedRelease.id,
        { parent: blanket.id, amount: releaseAmount },
      );
      return {
        release_po: savedRelease,
        remaining_committed: remaining - releaseAmount,
      };
    });
  }

  // ============================================================
  // 3-Way Match
  // ============================================================

  async performThreeWayMatch(orgId: string, poId: string) {
    const isolation = this.dataSource.options.type === 'postgres' ? 'REPEATABLE READ' : 'SERIALIZABLE';
    return this.dataSource.transaction(isolation, async (manager) => {
      const po = await manager.getRepository(PurchaseOrder).findOne({
        where: { id: poId, organization_id: orgId },
        relations: ['order_items'],
      });
      if (!po) throw new NotFoundException('Purchase order not found');

      const limit = 200;
      const deliveries = await manager.getRepository(Delivery).find({
        where: { purchase_order_id: po.id, status: 'received' },
        order: { created_at: 'ASC', id: 'ASC' },
        take: limit + 1,
      });
      const invoices = await manager.getRepository(Invoice).find({
        where: {
          organization_id: orgId,
          po_id: po.id,
          type: In(['standard', 'credit_note']),
          status: Not(In(['cancelled', 'void', 'refunded'])),
        },
        order: { created_at: 'ASC', id: 'ASC' },
        take: limit + 1,
      });
      const inbound = await manager
        .getRepository(InboundReceipt)
        .createQueryBuilder('receipt')
        .innerJoin(InboundPlan, 'plan', 'plan.id = receipt.plan_id AND plan.organization_id = receipt.organization_id')
        .where('plan.organization_id = :orgId AND plan.purchase_order_id = :poId', { orgId, poId })
        .select('plan.order_line_id', 'order_item_id')
        .addSelect('SUM(receipt.accepted_quantity)', 'accepted')
        .addSelect('SUM(receipt.rejected_quantity)', 'rejected')
        .addSelect('COUNT(*)', 'receipt_count')
        .groupBy('plan.order_line_id')
        .getRawMany<InboundLineEvidence>();
      const returns = await manager
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .where(
          'ret.organization_id = :orgId AND ret.purchase_order_id = :poId AND ret.status IN (:...activeStatuses)',
          { orgId, poId, activeStatuses: ACTIVE_RETURN_STATUSES },
        )
        .select('ret.order_line_id', 'order_item_id')
        .addSelect('SUM(ret.returned_quantity - ret.recovered_quantity)', 'returned')
        .addSelect('COUNT(*)', 'return_count')
        .addSelect(
          "SUM(CASE WHEN ret.credit_status = 'pending_claim' THEN 1 ELSE 0 END)",
          'pending_claims',
        )
        .groupBy('ret.order_line_id')
        .getRawMany<InboundLineReturnEvidence>();
      const evidence = deliveries.slice(0, limit);
      return {
        ...reconcilePurchaseOrder(
          po,
          evidence,
          inbound,
          invoices.slice(0, limit),
          deliveries.length > limit || invoices.length > limit,
          returns,
        ),
        po,
        receipt: evidence,
      };
    });
  }

  async exportPurchaseOrdersCsv(orgId: string, actorId?: string) {
    const limit = 10_000;
    const rows = await this.poRepo.find({
      where: { organization_id: orgId },
      relations: ['order_items'],
      order: { created_at: 'DESC', id: 'DESC' },
      take: limit + 1,
    });
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit);
    const content = serializeCsv(
      [
        { header: 'PO Number', key: 'po_number' },
        { header: 'Type', key: (r) => r.po_type || 'standard' },
        { header: 'Status', key: 'status' },
        { header: 'Supplier', key: 'supplier_name' },
        { header: 'Currency', key: 'currency' },
        { header: 'Total Amount', key: 'total_amount' },
        { header: 'Line Count', key: (r) => (Array.isArray(r.order_items) ? r.order_items.length : 0) },
        { header: 'Expected Delivery', key: 'expected_delivery_date' },
        { header: 'Actual Delivery', key: 'actual_delivery_date' },
        { header: 'Payment Terms', key: 'payment_terms' },
        { header: 'Incoterms', key: 'incoterms' },
        { header: 'Created At', key: 'created_at' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.audit(orgId, actorId, 'po.exported', 'purchase_order', 'export', {
      count: data.length,
      truncated,
    });
    return { filename: csvFilename('purchase-orders'), content, count: data.length, truncated };
  }

  // ============================================================
  // Supplier Scorecard (time-series)
  // ============================================================

  async getSupplierScorecard(orgId: string, supplierId: string): Promise<any> {
    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    // Scorecards are private operational intelligence: only the caller's own
    // BOM matches may contribute. Without this scope any organisation could
    // read another tenant's supplier ratings and component history.
    const blueprints = await this.blueprintRepo.find({
      where: { organization_id: orgId },
      select: ['id'],
    });
    let matches: SupplierProductMatch[] = [];
    if (blueprints.length > 0) {
      const items = await this.blueprintItemRepo.find({
        where: {
          blueprint_id: In(blueprints.map((blueprint) => blueprint.id)),
        },
        select: ['id'],
      });
      if (items.length > 0) {
        matches = await this.supplierMatchRepo.find({
          where: {
            supplier_profile_id: supplierId,
            bom_item_id: In(items.map((item) => item.id)),
          },
        });
      }
    }
    const allRatings = matches.map((m) => ({
      reliability: Number(m.reliability_score) || 0,
      delivery: Number(m.delivery_rating) || 0,
      quality: Number(m.quality_rating) || 0,
      response: Number(m.response_time_rating) || 0,
    }));
    const avg = (key: string) => {
      const vals = allRatings
        .map((r) => r[key as keyof typeof r])
        .filter((v) => v > 0);
      return vals.length > 0
        ? vals.reduce((s, v) => s + v, 0) / vals.length
        : 0;
    };
    return {
      supplier_id: supplierId,
      supplier_name:
        supplier.company_name || supplier.description || supplierId,
      components_supplied: matches.length,
      avg_reliability_score: Number(avg('reliability').toFixed(2)),
      avg_delivery_score: Number(avg('delivery').toFixed(2)),
      avg_quality_score: Number(avg('quality').toFixed(2)),
      avg_response_score: Number(avg('response').toFixed(2)),
      overall_score: Number(
        (
          (avg('reliability') +
            avg('delivery') +
            avg('quality') +
            avg('response')) /
          4
        ).toFixed(2),
      ),
      history: matches.slice(0, 20).map((m) => ({
        id: m.id,
        reliability: m.reliability_score,
        quality: m.quality_rating,
        delivery: m.delivery_rating,
        role: m.role,
        status: m.status,
      })),
    };
  }

  // ============================================================
  // Supplier blacklist / block
  // ============================================================

  async blacklistSupplier(
    orgId: string,
    supplierId: string,
    reason: string,
    actorId?: string,
  ): Promise<{ supplier_id: string; blacklisted: true; reason: string }> {
    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const existing = await this.supplierBlacklistRepo.findOne({
      where: { organization_id: orgId, supplier_profile_id: supplierId },
    });
    if (!existing) {
      await this.supplierBlacklistRepo.save(
        this.supplierBlacklistRepo.create({
          organization_id: orgId,
          supplier_profile_id: supplierId,
          reason: reason?.trim() || null,
          created_by: actorId,
        }),
      );
    } else if (reason !== undefined) {
      existing.reason = reason?.trim() || null;
      await this.supplierBlacklistRepo.save(existing);
    }

    // Only this organisation's BOM matches are affected; the supplier remains
    // discoverable by every other buyer.
    await this.updateOrgSupplierMatchStatus(orgId, supplierId, 'blacklisted');

    await this.audit(
      orgId,
      actorId,
      'supplier.blacklist',
      'supplier',
      supplierId,
      { reason },
    );
    return {
      supplier_id: supplierId,
      blacklisted: true,
      reason: reason?.trim() || '',
    };
  }

  async unblacklistSupplier(
    orgId: string,
    supplierId: string,
    actorId?: string,
  ): Promise<{ supplier_id: string; blacklisted: false }> {
    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    await this.supplierBlacklistRepo.delete({
      organization_id: orgId,
      supplier_profile_id: supplierId,
    });

    await this.updateOrgSupplierMatchStatus(orgId, supplierId, 'active');

    await this.audit(
      orgId,
      actorId,
      'supplier.unblacklist',
      'supplier',
      supplierId,
    );
    return { supplier_id: supplierId, blacklisted: false };
  }

  async listBlacklistedSuppliers(orgId: string): Promise<SupplierBlacklist[]> {
    return this.supplierBlacklistRepo.find({
      where: { organization_id: orgId },
      relations: ['supplier_profile'],
      order: { created_at: 'DESC' },
    });
  }

  private async updateOrgSupplierMatchStatus(
    orgId: string,
    supplierId: string,
    status: string,
  ): Promise<void> {
    const blueprints = await this.blueprintRepo.find({
      where: { organization_id: orgId },
      select: ['id'],
    });
    if (!blueprints.length) return;
    const items = await this.blueprintItemRepo.find({
      where: { blueprint_id: In(blueprints.map((b) => b.id)) },
      select: ['id'],
    });
    if (!items.length) return;
    await this.supplierMatchRepo.update(
      {
        supplier_profile_id: supplierId,
        bom_item_id: In(items.map((item) => item.id)),
      },
      { status },
    );
  }

  // ============================================================
  // PO Acknowledgment (supplier-side accept/reject)
  // ============================================================

  async acknowledgePo(
    orgId: string,
    poId: string,
    data: { acknowledged: boolean; reason?: string; expected_delivery?: Date },
    actorId?: string,
  ): Promise<PurchaseOrder> {
    // The buyer org owns the PO; the supplier org must also be able to
    // acknowledge it. Resolve supplier access through its profile id.
    let po = await this.poRepo.findOne({
      where: { id: poId, organization_id: orgId },
      relations: ['order_items'],
    });

    if (!po) {
      const supplierProfile = await this.supplierProfileRepo.findOne({
        where: { org_id: orgId },
      });
      if (supplierProfile) {
        po = await this.poRepo.findOne({
          where: { id: poId, supplier_id: supplierProfile.id },
          relations: ['order_items'],
        });
      }
    }

    if (!po) throw new NotFoundException('Purchase order not found');
    if (po.organization_id === orgId) {
      throw new ForbiddenException(
        'Only the supplier can acknowledge or reject a purchase order',
      );
    }
    if (po.status !== 'pending_acknowledgement') {
      throw new BadRequestException(
        `Purchase order is not awaiting acknowledgement (status: ${po.status})`,
      );
    }
    if (data.acknowledged) {
      po.status = 'acknowledged';
      po.acknowledgment_date = new Date();
      if (data.expected_delivery)
        po.expected_delivery_date = data.expected_delivery;
    } else {
      po.status = 'rejected';
      po.rejection_reason = data.reason;
    }
    const saved = await this.poRepo.save(po);
    await this.audit(
      orgId,
      actorId,
      data.acknowledged ? 'po.acknowledge' : 'po.reject',
      'purchase_order',
      poId,
      data,
    );
    return saved;
  }

  // ============================================================
  // PO Cancellation
  // ============================================================

  async cancelPo(
    orgId: string,
    poId: string,
    reason: string,
    actorId?: string,
  ): Promise<PurchaseOrder> {
    const po = await this.getPoDetails(orgId, poId);
    if (['received', 'cancelled', 'closed'].includes(po.status)) {
      throw new BadRequestException(`Cannot cancel PO in status: ${po.status}`);
    }
    po.status = 'cancelled';
    po.cancellation_reason = reason;
    const saved = await this.poRepo.save(po);
    await this.audit(orgId, actorId, 'po.cancel', 'purchase_order', poId, {
      reason,
    });
    return saved;
  }

  // ============================================================
  // PO Close
  // ============================================================

  async closePo(
    orgId: string,
    poId: string,
    actorId?: string,
  ): Promise<PurchaseOrder> {
    const po = await this.getPoDetails(orgId, poId);
    const allowedNext = this.ALLOWED_PO_TRANSITIONS[po.status] || [];
    if (!allowedNext.includes('closed')) {
      throw new BadRequestException(
        `Cannot close a purchase order in status '${po.status}'`,
      );
    }
    po.status = 'closed';
    po.closed_at = new Date();
    const saved = await this.poRepo.save(po);
    await this.audit(orgId, actorId, 'po.close', 'purchase_order', poId);
    return saved;
  }

  // ============================================================
  // Bulk operations
  // ============================================================

  private readonly ALLOWED_PO_TRANSITIONS: Record<string, string[]> = {
    draft: ['pending_approval', 'cancelled'],
    pending_approval: ['pending_acknowledgement', 'rejected', 'cancelled'],
    pending_acknowledgement: ['acknowledged', 'rejected', 'cancelled'],
    acknowledged: ['in_transit', 'received', 'cancelled'],
    in_transit: ['received', 'cancelled'],
    received: ['closed'],
    rejected: [],
    cancelled: [],
    closed: [],
    open: ['closed'],
    released: ['received', 'closed'],
  };

  async bulkUpdatePoStatus(
    orgId: string,
    poIds: string[],
    status: string,
    actorId?: string,
  ): Promise<{ updated: number }> {
    if (!poIds || poIds.length === 0) return { updated: 0 };
    if (['acknowledged', 'rejected'].includes(status)) {
      throw new BadRequestException(
        'Purchase order acknowledgement is recorded by the supplier',
      );
    }
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PurchaseOrder);
      const query = repo
        .createQueryBuilder('po')
        .where('po.id IN (:...ids) AND po.organization_id = :org', {
          ids: poIds,
          org: orgId,
        })
        .orderBy('po.id', 'ASC');
      if (this.dataSource.options.type === 'postgres')
        query.setLock('pessimistic_write');
      const pos = await query.getMany();
      if (!pos.length) return { updated: 0 };
      if (status === 'pending_acknowledgement' && pos.some(po => po.status === 'pending_approval')) {
        throw new ConflictException('Use the approval workflow to release purchase orders');
      }
      const invalid = pos.filter(
        (po) =>
          !(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes(status),
      );
      if (invalid.length)
        throw new BadRequestException(
          `Cannot transition PO(s) ${invalid.map((po) => po.po_number).join(', ')} to '${status}'`,
        );
      if (['cancelled', 'received', 'closed'].includes(status)) {
        const incoming = await manager.getRepository(InboundPlan).count({
          where: {
            purchase_order_id: In(pos.map((po) => po.id)),
            status: In(OPEN_INBOUND_STATUSES),
          },
        });
        if (incoming)
          throw new ConflictException(
            'Receive or cancel open incoming commitments before changing purchase-order status',
          );
      }
      const result = await repo.update(
        { id: In(pos.map((po) => po.id)), organization_id: orgId },
        {
          status,
          ...(status === 'received'
            ? {
                actual_delivery_date: () =>
                  'COALESCE(actual_delivery_date, CURRENT_DATE)',
              }
            : {}),
          ...(status === 'closed' ? { closed_at: new Date() } : {}),
        },
      );
      await manager.getRepository(AuditLog).save(
        pos.map((po) => ({
          organization_id: orgId,
          actor_user_id: actorId,
          action: 'po.bulk_status',
          resource_type: 'purchase_order',
          resource_id: po.id,
          metadata: { before: po.status, status },
        })),
      );
      return { updated: result.affected || 0 };
    });
  }

  async bulkCreateQuoteRequests(
    orgId: string,
    items: any[],
    actorId?: string,
  ): Promise<QuoteRequest[]> {
    const rfqs: QuoteRequest[] = [];
    for (const dto of items) {
      const rfq = this.quoteReqRepo.create({
        ...dto,
        organization_id: orgId,
        status: 'draft',
      });
      const saved = (await this.quoteReqRepo.save(
        rfq,
      )) as unknown as QuoteRequest;
      rfqs.push(saved);
    }
    await this.audit(
      orgId,
      actorId,
      'rfq.bulk_create',
      'quote_request',
      rfqs.map((r) => r.id).join(','),
      { count: rfqs.length },
    );
    return rfqs;
  }

  // ============================================================
  // Approval - additional lifecycle methods
  // ============================================================

  async delegateApproval(
    orgId: string,
    approvalId: string,
    delegateToUserId: string,
    actorId?: string,
  ): Promise<Approval> {
    const approval = await this.approvalRepo.findOne({
      where: { id: approvalId, organization_id: orgId },
    });
    if (!approval) throw new NotFoundException('Approval not found');
    if (!isOpenApproval(approval.status)) {
      throw new ConflictException('Only open approvals can be delegated');
    }
    approval.delegated_to_user_id = delegateToUserId;
    approval.delegated_at = new Date();
    const saved = await this.approvalRepo.save(approval);
    await this.audit(
      orgId,
      actorId,
      'approval.delegate',
      'approval',
      approvalId,
      { delegate_to: delegateToUserId },
    );
    return saved;
  }

  async escalateApproval(
    orgId: string,
    approvalId: string,
    reason: string,
    actorId?: string,
  ): Promise<Approval> {
    const approval = await this.approvalRepo.findOne({
      where: { id: approvalId, organization_id: orgId },
    });
    if (!approval) throw new NotFoundException('Approval not found');
    if (!isOpenApproval(approval.status)) {
      throw new ConflictException('Only open approvals can be escalated');
    }
    if (approval.status === 'escalated') return approval;
    approval.status = 'escalated';
    approval.escalation_reason = reason;
    approval.escalated_at = new Date();
    const saved = await this.approvalRepo.save(approval);
    await this.audit(
      orgId,
      actorId,
      'approval.escalate',
      'approval',
      approvalId,
      { reason },
    );
    return saved;
  }

  // ============================================================
  // Public supplier discovery (from marketplace)
  // ============================================================

  async discoverSuppliers(
    category?: string,
    region?: string,
    verified?: boolean,
  ): Promise<SupplierProfile[]> {
    const where: any = { is_blacklisted: false };
    if (verified !== undefined) where.is_verified = verified;
    let profiles = await this.supplierProfileRepo.find({ where, take: 100 });
    if (region) profiles = profiles.filter((p) => p.region === region);
    if (category)
      profiles = profiles.filter(
        (p) =>
          Array.isArray((p as any).main_products) &&
          (p as any).main_products.includes(category),
      );
    return profiles;
  }

  // ============================================================
  // Private helpers
  // ============================================================

  private async assertOwnership(
    orgId: string,
    blueprintId: string,
  ): Promise<void> {
    const bp = await this.blueprintRepo.findOne({
      where: { id: blueprintId, organization_id: orgId },
    });
    if (!bp)
      throw new NotFoundException('Blueprint not found for this organization');
  }

  private async ensureAccess(orgId: string, rfqId: string): Promise<void> {
    const rfq = await this.quoteReqRepo.findOne({
      where: { id: rfqId, organization_id: orgId },
    });
    if (!rfq)
      throw new NotFoundException(
        'Sourcing request not found for this organization',
      );
  }

  private async audit(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: any,
  ): Promise<void> {
    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    }
  }
}
