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
import { Repository, DataSource, In, Not } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { AuditLog } from '../audit/entities/audit-log.entity';
import {
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from '../inbound/entities/inbound.entity';
import { InboundReturn } from '../inbound/entities/supplier-return.entity';
import { InboundLandedCost } from '../inbound/entities/landed-cost.entity';
import { OperationTask } from '../operations/entities/operation-task.entity';
import { netReceivedUnits } from '../inbound/supplier-return.util';
import { Invoice } from '../payment/entities';
import { stockQuantity, stockUnits } from '../utils/quantity.util';
import { Blueprint } from './entities/blueprint.entity';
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
import { ApprovalStep } from './entities/approval-step.entity';
import { Budget } from './entities/budget.entity';
import { CostCenter } from './entities/cost-center.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { SupplierBlacklist } from './entities/supplier-blacklist.entity';
import {
  RATE_CONTRACT_STATUSES,
  RateContract,
  type RateContractLine,
  type RateContractStatus,
} from './entities/rate-contract.entity';
import { NotificationService } from '../notifications/services/notification.service';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { Organization } from '../iam/entities/organization.entity';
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
    @InjectRepository(Delivery)
    private readonly deliveryRepo: Repository<Delivery>,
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
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Blueprint Operations
  // ============================================================

  async createBlueprint(
    orgId: string,
    dto: CreateBlueprintDto,
    actorId?: string,
  ): Promise<Blueprint> {
    requireFields(dto, ['name']);
    const name = requireString(dto.name, 'name', { min: 1, max: 300 });
    requireNumber(dto.estimated_cost, 'estimated_cost', { min: 0 });
    optionalDate(dto.target_completion_date, 'target_completion_date');
    const blueprint = this.blueprintRepo.create({
      ...dto,
      name,
      organization_id: orgId,
      status: dto.status || 'draft',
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
      dto,
    );
    return saved;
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
    const bp = await this.getBlueprint(orgId, id);
    const allowed: Array<keyof Blueprint> = [
      'name',
      'description',
      'status',
      'product_id',
      'target_completion_date',
      'estimated_cost',
      'tags',
      'assembly_workflow',
      'qc_checkpoints',
      'packaging_info',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (bp as any)[key] = dto[key];
    }
    bp.updated_at = new Date();
    const saved = await this.blueprintRepo.save(bp);

    await this.audit(orgId, actorId, 'blueprint.update', 'blueprint', id);
    return saved;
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

    const item = this.blueprintItemRepo.create({
      ...dto,
      blueprint_id: blueprintId,
      status: 'active',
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
    const rfq = await this.quoteReqRepo.findOne({
      where: { id: rfqId, organization_id: orgId },
      relations: [
        'blueprint',
        'blueprint.bom_items',
        'blueprint.bom_items.supplier_matches',
      ],
    });
    if (!rfq) throw new NotFoundException('Sourcing request not found');

    const inferredSupplierIds =
      rfq.blueprint?.bom_items
        ?.flatMap((item: BlueprintItem) => item.supplier_matches || [])
        .map((match: SupplierProductMatch) => match.supplier_profile_id)
        .filter(Boolean) || [];
    const invitedSupplierIds = Array.from(
      new Set([
        ...(supplierIds || []),
        ...(rfq.invited_supplier_ids || []),
        ...inferredSupplierIds,
      ]),
    );
    if (invitedSupplierIds.length === 0) {
      throw new BadRequestException(
        'Select at least one supplier or add supplier matches before sending this sourcing request',
      );
    }

    rfq.status = 'sent';
    rfq.invited_supplier_ids = invitedSupplierIds;
    rfq.sent_at = new Date();
    const saved = await this.quoteReqRepo.save(rfq);

    const suppliers = await this.supplierProfileRepo.find({
      where: { id: In(invitedSupplierIds) },
    });
    await Promise.all(
      suppliers
        .filter((supplier) => supplier.org_id)
        .map((supplier) =>
          this.notificationService.broadcast(supplier.org_id, {
            type: 'rfq_received',
            title: 'New sourcing request available',
            body: `${saved.title || 'A sourcing request'} is open for your quote response.`,
            priority: saved.priority === 'high' ? 'high' : 'normal',
            metadata: {
              rfq_id: saved.id,
              buyer_org_id: orgId,
              action: '/workspace/inquiries',
            },
          }),
        ),
    );

    await this.audit(orgId, actorId, 'rfq.send', 'quote_request', rfqId, {
      invited_supplier_count: invitedSupplierIds.length,
    });
    return saved;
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
    }
    requireNumber(dto.shipping_cost, 'shipping_cost', { min: 0 });
    requireNumber(dto.tax_amount, 'tax_amount', { min: 0 });
    requireNumber(dto.discounts, 'discounts', { min: 0 });

    const rfq = await this.quoteReqRepo.findOne({
      where: { id: dto.quote_request_id },
    });

    let inquiry = null;
    if (!rfq) {
      inquiry = await this.inquiryRepo.findOne({
        where: { id: dto.quote_request_id },
      });
      if (!inquiry) {
        throw new NotFoundException('Sourcing inquiry context not found');
      }
    }

    // Resolve the supplier profile for the calling organisation. Older
    // clients sent the organisation id (or nothing) instead of the profile
    // id, and no onboarding flow existed to create the profile. Resolve by
    // profile id first, then by organisation, and create a minimal profile on
    // demand so the inquiry -> quote flow is never blocked.
    let supplier: SupplierProfile | null = null;
    if (dto.supplier_profile_id) {
      supplier = await this.supplierProfileRepo.findOne({
        where: { id: dto.supplier_profile_id },
      });
      if (supplier && supplier.org_id !== orgId) {
        throw new BadRequestException(
          'Supplier profile does not belong to your organization',
        );
      }
    }
    if (!supplier) {
      supplier = await this.supplierProfileRepo.findOne({
        where: { org_id: orgId },
      });
    }
    if (!supplier) {
      supplier = await this.ensureSupplierProfile(orgId);
    }
    if (supplier.org_id !== orgId) {
      throw new BadRequestException(
        'Supplier profile does not belong to your organization',
      );
    }

    // If a legacy quote request is present, ensure the supplier was invited
    if (rfq && !rfq.invited_supplier_ids?.includes(supplier.id)) {
      throw new BadRequestException(
        'Supplier is not invited to this sourcing request',
      );
    }

    // If Inquiry is present, ensure the calling organization is the supplier for the inquiry
    if (inquiry && inquiry.supplier_org_id !== orgId) {
      throw new BadRequestException(
        'You are not the supplier for this inquiry',
      );
    }

    const computedLineTotal = (dto.line_items || []).reduce(
      (sum, line) =>
        sum + Number(line.quantity || 0) * Number(line.unit_price || 0),
      0,
    );
    const totalAmount =
      computedLineTotal > 0
        ? Math.round(computedLineTotal * 100) / 100
        : Number(dto.total_amount) || 0;
    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      throw new BadRequestException(
        'Quote total must be a non-negative amount',
      );
    }

    const { line_items, ...restDto } = dto;
    const quote = this.quoteRepo.create({
      ...restDto,
      supplier_profile_id: supplier.id,
      quote_request_id: rfq ? rfq.id : null,
      inquiry_id: inquiry ? inquiry.id : null,
      organization_id: orgId,
      // Status is server-controlled: a supplier submits, only the buyer can
      // accept/reject later. Never let the request body start as 'accepted'.
      status: 'submitted',
      total_amount: totalAmount,
      currency: dto.currency || 'INR',
    } as any);
    const saved = (await this.quoteRepo.save(quote)) as unknown as Quote;

    // Save line items
    if (line_items && line_items.length > 0) {
      const items = line_items.map((line: QuoteLineItemDto) =>
        this.quoteLineItemRepo.create({
          ...line,
          quote_id: saved.id,
          total_price:
            Math.round(
              Number(line.quantity || 0) * Number(line.unit_price || 0) * 100,
            ) / 100,
        }),
      );
      await this.quoteLineItemRepo.save(items);
    }

    await this.audit(orgId, actorId, 'quote.submit', 'quote', saved.id, {
      rfq_id: rfq ? rfq.id : null,
      inquiry_id: inquiry ? inquiry.id : null,
    });

    if (rfq) {
      await this.notificationService.broadcast(rfq.organization_id, {
        type: 'quote_received',
        title: 'New supplier quote received',
        body: `A quote for ${rfq.title || `sourcing request ${rfq.id.slice(0, 8)}`} is ready for comparison.`,
        priority: 'normal',
        metadata: {
          quote_id: saved.id,
          rfq_id: rfq.id,
          action: '/workspace/quotes',
        },
      });
    } else if (inquiry) {
      await this.notificationService.broadcast(inquiry.buyer_org_id, {
        type: 'quote_received',
        title: 'New supplier quote received',
        body: `A quote for inquiry regarding "${inquiry.product_name || 'Materials Sourcing'}" has been submitted.`,
        priority: 'normal',
        metadata: {
          quote_id: saved.id,
          inquiry_id: inquiry.id,
          action: '/workspace/inquiries',
        },
      });
    }

    return this.getQuoteDetails(orgId, saved.id);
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

  async acceptQuote(
    orgId: string,
    quoteId: string,
    actorId?: string,
  ): Promise<Quote> {
    const quote = await this.getQuoteDetails(orgId, quoteId);

    // Only the buyer (quote request or inquiry owner) can accept quotes
    let buyerOrgId = quote.quote_request?.organization_id;
    if (!buyerOrgId && quote.inquiry_id) {
      const inquiry = await this.inquiryRepo.findOne({
        where: { id: quote.inquiry_id },
      });
      buyerOrgId = inquiry?.buyer_org_id;
    }

    if (!buyerOrgId || buyerOrgId !== orgId) {
      throw new BadRequestException('Only the buyer can accept a quote');
    }

    if (!['submitted', 'pending', 'under_review'].includes(quote.status)) {
      if (quote.status === 'accepted') return quote;
      throw new BadRequestException(
        `Cannot accept quote in status: ${quote.status}`,
      );
    }
    // One award per RFQ/inquiry. A supplier can edit a losing quote back to
    // under_review; without this guard the buyer could accept it too and end
    // up with two accepted quotes and two POs for the same request.
    const siblingScope = quote.quote_request_id
      ? { quote_request_id: quote.quote_request_id }
      : quote.inquiry_id
        ? { inquiry_id: quote.inquiry_id }
        : null;
    if (siblingScope) {
      const alreadyAccepted = await this.quoteRepo.findOne({
        where: { ...siblingScope, status: 'accepted', id: Not(quoteId) },
      });
      if (alreadyAccepted) {
        throw new BadRequestException(
          'Another quote was already accepted for this request; a second award is not allowed',
        );
      }
    }
    quote.status = 'accepted';
    const saved = await this.quoteRepo.save(quote);
    if (quote.quote_request) {
      quote.quote_request.status = 'awarded';
      await this.quoteReqRepo.save(quote.quote_request);
      await this.quoteRepo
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
      await this.quoteRepo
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
    await this.audit(orgId, actorId, 'quote.accept', 'quote', quoteId, {
      rfq_id: quote.quote_request_id,
      amount: quote.total_amount,
    });
    return saved;
  }

  async rejectQuote(
    orgId: string,
    quoteId: string,
    reason?: string,
    actorId?: string,
  ): Promise<Quote> {
    const quote = await this.getQuoteDetails(orgId, quoteId);

    // Only the buyer (quote request or inquiry owner) can reject quotes
    let buyerOrgId = quote.quote_request?.organization_id;
    if (!buyerOrgId && quote.inquiry_id) {
      const inquiry = await this.inquiryRepo.findOne({
        where: { id: quote.inquiry_id },
      });
      buyerOrgId = inquiry?.buyer_org_id;
    }

    if (!buyerOrgId || buyerOrgId !== orgId) {
      throw new BadRequestException('Only the buyer can reject a quote');
    }

    if (['accepted', 'rejected', 'not_selected'].includes(quote.status)) {
      return quote;
    }
    quote.status = 'rejected';
    quote.notes = reason
      ? `${quote.notes || ''}\nRejected: ${reason}`.trim()
      : quote.notes;
    const saved = await this.quoteRepo.save(quote);
    await this.audit(orgId, actorId, 'quote.reject', 'quote', quoteId, {
      reason,
    });
    return saved;
  }

  async updateQuote(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<Quote> {
    const quote = await this.getQuoteDetails(orgId, id);

    // Only the supplier (quote submitter) can edit/negotiate charges
    if (quote.organization_id !== orgId) {
      throw new BadRequestException('Only the supplier can edit quote charges');
    }

    if (quote.status === 'accepted') {
      throw new BadRequestException('Cannot modify an accepted quote');
    }

    if (quote.status === 'rejected' || quote.status === 'not_selected') {
      quote.status = 'under_review';
    }

    if (dto.shipping_cost !== undefined) {
      quote.shipping_cost = requireNumber(dto.shipping_cost, 'shipping_cost', {
        min: 0,
      });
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
            item.unit_price = requireNumber(lineDto.unit_price, 'unit_price', {
              min: 0,
            });
          }
          item.total_price = Number(item.unit_price) * Number(item.quantity);
          if (lineDto.lead_time_days !== undefined) {
            item.lead_time_days = lineDto.lead_time_days;
          }
          await this.quoteLineItemRepo.save(item);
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
    await this.quoteRepo.save(quote);

    await this.audit(orgId, actorId, 'quote.update', 'quote', id, {
      total_amount: quote.total_amount,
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
    const approval = this.approvalRepo.create({
      ...dto,
      organization_id: orgId,
      requested_by_user_id: dto.requested_by_user_id || actorId,
      approver_user_id: dto.approver_user_id,
      status: 'pending',
      metadata,
    });
    const saved = await this.approvalRepo.save(approval);

    await this.audit(orgId, actorId, 'approval.request', 'approval', saved.id, {
      resource_type: dto.resource_type,
      resource_id: dto.resource_id,
      amount: metadata.amount,
    });

    if (dto.approver_user_id) {
      await this.notificationService.sendInApp(dto.approver_user_id, {
        title: 'Approval required',
        body: `${dto.resource_type} ${dto.resource_id.slice(0, 8)} is awaiting your decision.`,
        type: 'approval_required',
        action: '/workspace/approvals',
        priority: saved.priority === 'high' ? 'high' : 'normal',
      });
    } else {
      await this.notificationService.broadcast(orgId, {
        type: 'approval_required',
        title: 'Approval required',
        body: `${dto.resource_type} ${dto.resource_id.slice(0, 8)} is awaiting review.`,
        priority: saved.priority === 'high' ? 'high' : 'normal',
        metadata: {
          approval_id: saved.id,
          resource_type: dto.resource_type,
          resource_id: dto.resource_id,
          action: '/workspace/approvals',
        },
      });
    }

    return saved;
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
    if (approval.status !== 'pending') {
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

  async listApprovals(orgId: string, status?: string): Promise<Approval[]> {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.approvalRepo.find({ where, order: { created_at: 'DESC' } });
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
    const policy = this.approvalPolicyRepo.create({
      ...data,
      name,
      organization_id: orgId,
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
    try {
      const policies = await this.getApprovalPolicies(orgId);
      for (const policy of policies) {
        const rules = policy.rules;
        const min = Number(rules?.min_amount ?? 0);
        const max = Number(rules?.max_amount ?? Infinity);
        if (calculatedTotal >= min && calculatedTotal <= max) {
          requiresApproval = true;
          matchingPolicy = policy;
          break;
        }
      }
    } catch (err) {
      this.logger.error(`Error checking approval policies: ${err.message}`);
    }

    // The client controls neither branch: a matching policy always requires
    // approval, and an unmatched PO always starts pending supplier ack.
    const initialStatus = requiresApproval
      ? 'pending_approval'
      : 'pending_acknowledgement';

    const po = this.poRepo.create({
      ...dto,
      organization_id: orgId,
      po_number: dto.po_number || (await this.generatePoNumber(orgId)),
      quote_id: dto.quote_id,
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
        dto.delivery_date ||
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
    const saved = await this.savePurchaseOrder(po, orgId, dto.po_number);

    await this.audit(orgId, actorId, 'po.create', 'purchase_order', saved.id, {
      quote_id: dto.quote_id,
      requires_approval: requiresApproval,
    });
    void this.webhooks?.dispatchEvent(orgId, 'po.created', {
      po_id: saved.id,
      po_number: saved.po_number,
      supplier_name: saved.supplier_name,
      total_amount: saved.total_amount,
      currency: saved.currency,
      status: saved.status,
    });

    if (requiresApproval && matchingPolicy) {
      // Create approval request automatically
      await this.requestApproval(
        orgId,
        {
          resource_type: 'purchase_order',
          resource_id: saved.id,
          requested_by_user_id: actorId,
          priority: 'high',
          policy_id: matchingPolicy.id,
          comment: `Automated approval routing for PO ${saved.po_number} with value INR ${saved.total_amount.toLocaleString()}.`,
        },
        actorId,
      );

      await this.notificationService.broadcast(orgId, {
        type: 'po_created',
        title: 'Purchase order awaiting approval',
        body: `${saved.po_number} requires management approval before being dispatched.`,
        priority: 'high',
        metadata: {
          po_id: saved.id,
          quote_id: quote.id,
          action: '/workspace/approvals',
        },
      });
    } else {
      // Notify buyer organization
      await this.notificationService.broadcast(orgId, {
        type: 'po_created',
        title: 'Purchase order created',
        body: `${saved.po_number} was created from accepted quote ${quote.id.slice(0, 8)}.`,
        priority: 'high',
        metadata: {
          po_id: saved.id,
          quote_id: quote.id,
          action: '/workspace/orders',
        },
      });

      // Notify supplier organization immediately
      if (supplier?.org_id) {
        await this.notificationService.broadcast(supplier.org_id, {
          type: 'po_received',
          title: 'Purchase order received',
          body: `${saved.po_number} is awaiting supplier acknowledgement.`,
          priority: 'high',
          metadata: {
            po_id: saved.id,
            buyer_org_id: orgId,
            action: '/workspace/orders',
          },
        });
      }
    }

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
      const supplierProfileRepo =
        this.supplierProfileRepo ||
        this.dataSource.getRepository(SupplierProfile);
      const supplierProfile = await supplierProfileRepo.findOne({
        where: { org_id: orgId },
        select: ['id'],
      });
      if (supplierProfile?.id) {
        where.push({ id: poId, supplier_id: supplierProfile.id });
      }
    }
    const poRepo = this.poRepo || this.dataSource.getRepository(PurchaseOrder);
    const po = await poRepo.findOne({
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

  async performThreeWayMatch(
    orgId: string,
    poId: string,
    actorId?: string,
  ): Promise<{
    matched: boolean;
    discrepancies: any[];
    po: PurchaseOrder;
    receipt: any;
    receipts: InboundReceipt[];
    invoices: Invoice[];
    line_matches: any[];
    unreconciled_returns: any[];
    summary: Record<string, number>;
  }> {
    const po = await this.getPoDetails(orgId, poId);
    const deliveryRepo =
      this.deliveryRepo || this.dataSource.getRepository(Delivery);
    const [deliveries, plans, invoices] = await Promise.all([
      deliveryRepo.find({ where: { purchase_order_id: poId } }),
      this.dataSource.getRepository(InboundPlan).find({
        where: { purchase_order_id: poId, organization_id: orgId },
        select: ['id', 'order_line_id'],
      }),
      this.dataSource.getRepository(Invoice).find({
        where: { organization_id: orgId, po_id: poId },
        order: { invoice_date: 'DESC' },
      }),
    ]);
    const planIds = plans.map((plan) => plan.id);
    const [inboundReceipts, completedReturns] = planIds.length
      ? await Promise.all([
          this.dataSource.getRepository(InboundReceipt).find({
            where: { organization_id: orgId, plan_id: In(planIds) },
            select: ['id', 'plan_id', 'accepted_quantity', 'created_at'],
          }),
          this.dataSource.getRepository(InboundReturn).find({
            where: {
              organization_id: orgId,
              plan_id: In(planIds),
              status: 'completed',
            },
            select: [
              'id',
              'plan_id',
              'order_line_id',
              'reference',
              'sku',
              'item_name',
              'quantity',
              'reason',
              'disposition',
              'recovery_status',
            ],
          }),
        ])
      : [[], []];

    const planById = new Map(plans.map((plan) => [plan.id, plan]));
    const legacyByLine = new Map<string, number>();
    for (const delivery of deliveries) {
      if (!Array.isArray(delivery.items_received)) continue;
      for (const row of delivery.items_received) {
        const lineId = String(row?.order_item_id || '');
        if (!lineId) continue;
        legacyByLine.set(
          lineId,
          (legacyByLine.get(lineId) || 0) +
            stockUnits(Number(row?.quantity_received || 0)),
        );
      }
    }
    const inboundByLine = new Map<string, number>();
    for (const receipt of inboundReceipts) {
      const lineId = planById.get(receipt.plan_id)?.order_line_id;
      if (!lineId) continue;
      inboundByLine.set(
        lineId,
        (inboundByLine.get(lineId) || 0) +
          stockUnits(receipt.accepted_quantity),
      );
    }
    const returnsByLine = new Map<string, number>();
    for (const row of completedReturns) {
      if (!row.order_line_id) continue;
      returnsByLine.set(
        row.order_line_id,
        (returnsByLine.get(row.order_line_id) || 0) + stockUnits(row.quantity),
      );
    }

    const discrepancies: any[] = [];
    let matched = true;
    let orderedUnits = 0;
    let receivedUnits = 0;
    let returnedUnits = 0;
    let netReceived = 0;
    for (const item of po.order_items || []) {
      const ordered = stockUnits(item.quantity);
      const legacy = legacyByLine.get(item.id) || 0;
      const inbound = inboundByLine.get(item.id) || 0;
      const returned = returnsByLine.get(item.id) || 0;
      const net = netReceivedUnits(legacy, inbound, returned);
      orderedUnits += ordered;
      receivedUnits += legacy + inbound;
      returnedUnits += returned;
      netReceived += net;
      if (net < ordered) {
        matched = false;
        discrepancies.push({
          type: 'UNDER_RECEIPT',
          order_item_id: item.id,
          component_name: item.component_name,
          ordered: stockQuantity(ordered),
          received: stockQuantity(net),
          variance: stockQuantity(ordered - net),
          legacy_received: stockQuantity(legacy),
          inbound_received: stockQuantity(inbound),
          returned: stockQuantity(returned),
        });
      } else if (net > ordered) {
        matched = false;
        discrepancies.push({
          type: 'OVER_RECEIPT',
          order_item_id: item.id,
          component_name: item.component_name,
          ordered: stockQuantity(ordered),
          received: stockQuantity(net),
          variance: stockQuantity(net - ordered),
          legacy_received: stockQuantity(legacy),
          inbound_received: stockQuantity(inbound),
          returned: stockQuantity(returned),
        });
      }
    }

    // Invoice side of the match. Supports both document-level totals and
    // structured line_items referencing `order_item_id` (plus credit/debit
    // notes and unreconciled supplier credit returns).
    const countedInvoices = invoices.filter(
      (invoice) => !['draft', 'cancelled'].includes(invoice.status),
    );
    let invoiceTotal = 0;
    let creditTotal = 0;
    let debitTotal = 0;
    const invoicedUnitsByLine = new Map<string, number>();
    const invoicedValueByLine = new Map<string, number>();
    const hasStructuredLineForLine = new Set<string>();
    for (const invoice of countedInvoices) {
      const goodsValue =
        Number(invoice.subtotal || 0) - Number(invoice.discount_amount || 0);
      if (invoice.type === 'credit_note') creditTotal += goodsValue;
      else if (invoice.type === 'debit_note') debitTotal += goodsValue;
      else invoiceTotal += goodsValue;

      if (Array.isArray(invoice.line_items)) {
        const sign = invoice.type === 'credit_note' ? -1 : 1;
        for (const line of invoice.line_items) {
          const lineId = String(line?.order_item_id || '');
          if (!lineId) continue;
          hasStructuredLineForLine.add(lineId);
          const rawQty = Number(line?.quantity || 0);
          const qtyUnits =
            sign < 0 && rawQty < 0
              ? stockUnits(rawQty)
              : sign * stockUnits(Math.abs(rawQty));
          invoicedUnitsByLine.set(
            lineId,
            (invoicedUnitsByLine.get(lineId) || 0) + qtyUnits,
          );
          const lineVal =
            line?.total != null
              ? sign < 0 && Number(line.total) < 0
                ? Number(line.total)
                : sign * Math.abs(Number(line.total))
              : sign * Math.abs(rawQty) * Number(line?.unit_price || 0);
          invoicedValueByLine.set(
            lineId,
            (invoicedValueByLine.get(lineId) || 0) + lineVal,
          );
        }
      }
    }

    const lineMatches: any[] = [];
    for (const item of po.order_items || []) {
      const ordered = stockUnits(item.quantity);
      const legacy = legacyByLine.get(item.id) || 0;
      const inbound = inboundByLine.get(item.id) || 0;
      const returned = returnsByLine.get(item.id) || 0;
      const net = netReceivedUnits(legacy, inbound, returned);
      const hasLineInvoice = hasStructuredLineForLine.has(item.id);
      const invoicedQtyUnits = invoicedUnitsByLine.get(item.id) || 0;
      const invoicedQty = stockQuantity(invoicedQtyUnits);
      const invoicedVal = Number((invoicedValueByLine.get(item.id) || 0).toFixed(2));
      const poUnitPrice = Number(item.unit_price || 0);
      const invoicedUnitPrice =
        hasLineInvoice && invoicedQty > 0
          ? Number((invoicedVal / invoicedQty).toFixed(4))
          : null;

      let lineStatus = net === ordered ? 'matched' : 'receipt_variance';
      if (hasLineInvoice) {
        if (invoicedQtyUnits !== net) {
          matched = false;
          lineStatus = 'qty_variance';
          discrepancies.push({
            type: 'LINE_QTY_VARIANCE',
            order_item_id: item.id,
            component_name: item.component_name,
            ordered: stockQuantity(ordered),
            received: stockQuantity(net),
            invoiced: invoicedQty,
            variance: stockQuantity(invoicedQtyUnits - net),
          });
        }
        if (
          invoicedUnitPrice != null &&
          Math.abs(invoicedUnitPrice - poUnitPrice) >
            Math.max(0.01, poUnitPrice * 0.005)
        ) {
          matched = false;
          lineStatus = 'price_variance';
          discrepancies.push({
            type: 'LINE_PRICE_VARIANCE',
            order_item_id: item.id,
            component_name: item.component_name,
            po_unit_price: poUnitPrice,
            invoiced_unit_price: invoicedUnitPrice,
            variance: Number((invoicedUnitPrice - poUnitPrice).toFixed(4)),
          });
        }
      } else if (countedInvoices.length === 0 && po.total_amount > 0) {
        lineStatus = 'uninvoiced';
      }

      lineMatches.push({
        order_item_id: item.id,
        component_name: item.component_name,
        ordered: stockQuantity(ordered),
        legacy_received: stockQuantity(legacy),
        inbound_received: stockQuantity(inbound),
        returned: stockQuantity(returned),
        net_received: stockQuantity(net),
        invoiced_quantity: hasLineInvoice ? invoicedQty : null,
        po_unit_price: poUnitPrice,
        invoiced_unit_price: invoicedUnitPrice,
        line_status: lineStatus,
      });
    }

    const unreconciledReturns = completedReturns.filter(
      (ret) =>
        ret.disposition === 'credit' &&
        !['credited', 'settled'].includes(String(ret.recovery_status || '')),
    );
    if (unreconciledReturns.length > 0) {
      matched = false;
      for (const ret of unreconciledReturns) {
        discrepancies.push({
          type: 'RETURN_CREDIT_PENDING',
          return_id: ret.id,
          reference: ret.reference,
          component_name: ret.item_name,
          quantity: Number(ret.quantity),
          recovery_status: ret.recovery_status,
          message: `Completed credit return ${ret.reference} (${ret.quantity} units) is not yet reconciled with a supplier credit note`,
        });
      }
    }

    const netInvoiceTotal = invoiceTotal + debitTotal - creditTotal;
    const poTotal = Number(po.total_amount || 0);
    const tolerance = Math.max(1, poTotal * 0.005);
    if (poTotal > 0) {
      if (!countedInvoices.length) {
        matched = false;
        discrepancies.push({
          type: 'MISSING_INVOICE',
          ordered: poTotal,
          invoiced: 0,
          variance: poTotal,
          message:
            'No supplier invoice has been recorded for this purchase order',
        });
      } else if (Math.abs(netInvoiceTotal - poTotal) > tolerance) {
        matched = false;
        discrepancies.push({
          type: 'PRICE_VARIANCE',
          ordered: poTotal,
          invoiced: netInvoiceTotal,
          variance: netInvoiceTotal - poTotal,
          tolerance,
        });
      }
    }

    await this.audit(
      orgId,
      actorId,
      'po.three_way_match',
      'purchase_order',
      poId,
      {
        matched,
        discrepancy_count: discrepancies.length,
        invoice_count: countedInvoices.length,
        completed_returns: completedReturns.length,
        unreconciled_credit_returns: unreconciledReturns.length,
        inbound_receipts: inboundReceipts.length,
      },
    );
    return {
      matched,
      discrepancies,
      po,
      receipt: deliveries,
      receipts: inboundReceipts,
      invoices: countedInvoices,
      line_matches: lineMatches,
      unreconciled_returns: unreconciledReturns,
      summary: {
        ordered_quantity: stockQuantity(orderedUnits),
        received_quantity: stockQuantity(receivedUnits),
        returned_quantity: stockQuantity(returnedUnits),
        net_received_quantity: stockQuantity(netReceived),
        po_total: poTotal,
        invoice_total: invoiceTotal,
        credit_total: creditTotal,
        debit_total: debitTotal,
        net_invoice_total: netInvoiceTotal,
        invoice_count: countedInvoices.length,
        unreconciled_credit_returns: unreconciledReturns.length,
        tolerance,
      },
    };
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
    await this.webhooks?.dispatchEvent(
      po.organization_id,
      data.acknowledged ? 'po.acknowledged' : 'po.rejected',
      {
        po_id: saved.id,
        po_number: saved.po_number,
        status: saved.status,
        supplier_name: saved.supplier_name,
      },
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
    await this.webhooks?.dispatchEvent(orgId, 'po.cancelled', {
      po_id: saved.id,
      po_number: saved.po_number,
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
    approval.delegated_to_user_id = delegateToUserId;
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
    approval.status = 'escalated';
    approval.escalation_reason = reason;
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

  async createPoFromReplenishment(
    orgId: string,
    body: {
      supplier_name?: string;
      supplier_id?: string;
      currency?: string;
      delivery_date?: string;
      notes?: string;
      items: Array<{
        component_name: string;
        sku?: string;
        quantity: number;
        unit_price: number;
      }>;
    },
    actorId?: string,
  ): Promise<PurchaseOrder> {
    if (!Array.isArray(body?.items) || body.items.length === 0) {
      throw new BadRequestException('items must be a non-empty array');
    }
    if (body.items.length > 100) {
      throw new BadRequestException('Maximum 100 items per replenishment PO');
    }
    const cleanItems = body.items.map((row, idx) => {
      const name = requireString(
        row?.component_name || row?.sku || `Item ${idx + 1}`,
        `items[${idx}].component_name`,
        { min: 1, max: 300 },
      );
      const quantity = Math.max(
        1,
        Math.round(
          requireNumber(row?.quantity, `items[${idx}].quantity`, {
            required: true,
            min: 1,
            max: 1_000_000,
          }),
        ),
      );
      const unitPrice = requireNumber(
        row?.unit_price ?? 0,
        `items[${idx}].unit_price`,
        { min: 0, max: 1_000_000_000 },
      );
      return {
        component_name: row?.sku ? `${row.sku} — ${name}`.slice(0, 300) : name,
        quantity,
        unit_price: unitPrice,
        total_price: Number((quantity * unitPrice).toFixed(2)),
      };
    });
    const subtotal = Number(
      cleanItems.reduce((sum, i) => sum + i.total_price, 0).toFixed(2),
    );
    const poNumber = `PO-REP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;
    const deliveryDate = optionalDate(body?.delivery_date, 'delivery_date');

    return this.dataSource.transaction(async (manager) => {
      const poRepo = manager.getRepository(PurchaseOrder);
      const itemRepo = manager.getRepository(OrderItem);
      const draftPo = poRepo.create({
        organization_id: orgId,
        po_number: poNumber,
        status: 'acknowledged',
        total_amount: subtotal,
        currency: (body?.currency || 'INR').slice(0, 10),
        supplier_name: body?.supplier_name?.trim() || 'Replenishment Supplier',
        supplier_id: body?.supplier_id || null,
        po_type: 'standard',
        delivery_date: deliveryDate
          ? deliveryDate.toISOString().slice(0, 10)
          : undefined,
        notes:
          body?.notes ||
          'Generated from Stock Control replenishment recommendations',
        tax_details: {
          subtotal,
          shipping_cost: 0,
          tax_amount: 0,
          discounts: 0,
        },
      } as any) as unknown as PurchaseOrder;
      const savedPo = await poRepo.save(draftPo);
      const orderItems = await itemRepo.save(
        cleanItems.map((line) =>
          itemRepo.create({
            purchase_order_id: savedPo.id,
            component_name: line.component_name,
            quantity: line.quantity,
            unit_price: line.unit_price,
            total_price: line.total_price,
            status: 'pending',
          }),
        ),
      );
      savedPo.order_items = orderItems;
      await this.audit(
        orgId,
        actorId,
        'po.create_from_replenishment',
        'purchase_order',
        savedPo.id,
        { po_number: savedPo.po_number, item_count: orderItems.length, subtotal },
      );
      return savedPo;
    });
  }

  // ============================================================
  // Standing Supplier Rate Contracts & Compliant PO Generation
  // ============================================================

  async listRateContracts(
    orgId: string,
    filters: { status?: string; q?: string } = {},
  ): Promise<RateContract[]> {
    const repo = this.dataSource.getRepository(RateContract);
    const qb = repo
      .createQueryBuilder('rc')
      .where('rc.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('rc.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(rc.contract_number) LIKE :term OR LOWER(rc.title) LIKE :term OR LOWER(rc.supplier_name) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('rc.created_at', 'DESC').getMany();
  }

  async getRateContractSummary(orgId: string) {
    const contracts = await this.listRateContracts(orgId);
    const today = new Date();
    const soon = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const todayStr = today.toISOString().slice(0, 10);
    const active = contracts.filter((c) => c.status === 'active');
    const expiringSoon = active.filter(
      (c) => c.end_date >= todayStr && c.end_date <= soon,
    );
    const committedTotal = Number(
      contracts
        .filter((c) => ['active', 'draft', 'suspended'].includes(c.status))
        .reduce((s, c) => s + Number(c.committed_amount || 0), 0)
        .toFixed(2),
    );
    const consumedTotal = Number(
      contracts
        .reduce((s, c) => s + Number(c.consumed_amount || 0), 0)
        .toFixed(2),
    );
    const contractPos = await this.poRepo.count({
      where: { organization_id: orgId, po_type: 'contract' },
    });
    return {
      total_contracts: contracts.length,
      active_contracts: active.length,
      expiring_soon_30d: expiringSoon.length,
      committed_amount: committedTotal,
      consumed_amount: consumedTotal,
      utilization_pct:
        committedTotal > 0
          ? Number(((consumedTotal / committedTotal) * 100).toFixed(1))
          : 0,
      contract_pos_issued: contractPos,
    };
  }

  async createRateContract(
    orgId: string,
    body: {
      contract_number?: string;
      title: string;
      supplier_id?: string;
      supplier_name: string;
      currency?: string;
      status?: RateContractStatus;
      start_date: string;
      end_date: string;
      committed_amount: number;
      payment_terms?: string;
      incoterms?: string;
      notes?: string;
      items: RateContractLine[];
    },
    actorId?: string,
  ): Promise<RateContract> {
    requireFields(body, ['title', 'supplier_name', 'start_date', 'end_date']);
    const title = requireString(body.title, 'title', { min: 2, max: 250 });
    const supplierName = requireString(body.supplier_name, 'supplier_name', {
      min: 2,
      max: 300,
    });
    const startDate = requireDate(body.start_date, 'start_date')
      .toISOString()
      .slice(0, 10);
    const endDate = requireDate(body.end_date, 'end_date')
      .toISOString()
      .slice(0, 10);
    if (endDate <= startDate) {
      throw new BadRequestException('end_date must be after start_date');
    }
    const committedAmount = requireNumber(
      body.committed_amount,
      'committed_amount',
      { required: true, min: 0.01, max: 1_000_000_000 },
    );
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException(
        'Contract must contain at least one contracted item',
      );
    }
    if (body.items.length > 200) {
      throw new BadRequestException('Maximum 200 line items per rate contract');
    }
    const cleanItems: RateContractLine[] = body.items.map((line, index) => {
      const sku = requireString(line?.sku, `items[${index}].sku`, {
        min: 1,
        max: 100,
      });
      const componentName = requireString(
        line?.component_name,
        `items[${index}].component_name`,
        { min: 1, max: 300 },
      );
      const unit = String(line?.unit || 'units').trim().slice(0, 40) || 'units';
      const unitPrice = requireNumber(
        line?.contracted_unit_price,
        `items[${index}].contracted_unit_price`,
        { required: true, min: 0.01, max: 1_000_000_000 },
      );
      const minQty =
        line?.min_order_qty !== undefined
          ? requireNumber(line.min_order_qty, `items[${index}].min_order_qty`, {
              min: 1,
            })
          : undefined;
      const maxQty =
        line?.max_order_qty !== undefined
          ? requireNumber(line.max_order_qty, `items[${index}].max_order_qty`, {
              min: 1,
            })
          : undefined;
      if (minQty !== undefined && maxQty !== undefined && minQty > maxQty) {
        throw new BadRequestException(
          `items[${index}].min_order_qty cannot exceed max_order_qty`,
        );
      }
      return {
        sku,
        component_name: componentName,
        unit,
        contracted_unit_price: Number(unitPrice.toFixed(2)),
        ...(minQty !== undefined ? { min_order_qty: Math.round(minQty) } : {}),
        ...(maxQty !== undefined ? { max_order_qty: Math.round(maxQty) } : {}),
        ...(line?.lead_time_days !== undefined
          ? { lead_time_days: Math.max(0, Math.round(Number(line.lead_time_days))) }
          : {}),
      };
    });
    const status: RateContractStatus =
      body.status && RATE_CONTRACT_STATUSES.includes(body.status)
        ? body.status
        : 'active';
    const contractNumber =
      body.contract_number?.trim() ||
      `RC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;
    const repo = this.dataSource.getRepository(RateContract);
    try {
      const saved = await repo.save(
        repo.create({
          organization_id: orgId,
          contract_number: contractNumber.slice(0, 100),
          title,
          supplier_id: body.supplier_id || null,
          supplier_name: supplierName,
          currency: (body.currency || 'INR').trim().toUpperCase().slice(0, 10),
          status,
          start_date: startDate,
          end_date: endDate,
          committed_amount: Number(committedAmount.toFixed(2)),
          consumed_amount: 0,
          payment_terms: body.payment_terms?.trim()?.slice(0, 120) || null,
          incoterms: body.incoterms?.trim()?.slice(0, 50) || null,
          items: cleanItems,
          notes: body.notes?.trim() || '',
          created_by: actorId || null,
        }),
      );
      await this.audit(
        orgId,
        actorId,
        'rate_contract.create',
        'rate_contract',
        saved.id,
        {
          contract_number: saved.contract_number,
          committed_amount: saved.committed_amount,
          items_count: cleanItems.length,
        },
      );
      await this.webhooks?.dispatchEvent(orgId, 'rate_contract.created', {
        contract_id: saved.id,
        contract_number: saved.contract_number,
        supplier_name: saved.supplier_name,
        committed_amount: saved.committed_amount,
        currency: saved.currency,
      });
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          `Rate contract number ${contractNumber} already exists`,
        );
      }
      throw error;
    }
  }

  async getRateContract(
    orgId: string,
    id: string,
  ): Promise<{ contract: RateContract; released_orders: PurchaseOrder[] }> {
    const repo = this.dataSource.getRepository(RateContract);
    const contract = await repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Rate contract not found');
    const poRepo = this.poRepo || this.dataSource.getRepository(PurchaseOrder);
    const allContractPos = await poRepo.find({
      where: { organization_id: orgId, po_type: 'contract' },
      order: { created_at: 'DESC' },
      take: 100,
    });
    const releasedOrders = allContractPos.filter(
      (po) => po.tax_details?.contract_number === contract.contract_number,
    );
    return { contract, released_orders: releasedOrders };
  }

  async updateRateContract(
    orgId: string,
    id: string,
    body: {
      title?: string;
      end_date?: string;
      committed_amount?: number;
      payment_terms?: string;
      incoterms?: string;
      notes?: string;
      items?: RateContractLine[];
      version?: number;
    },
    actorId?: string,
  ): Promise<RateContract> {
    const repo = this.dataSource.getRepository(RateContract);
    const contract = await repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Rate contract not found');
    if (contract.status === 'terminated') {
      throw new ConflictException('Terminated contracts cannot be edited');
    }
    if (body.version !== undefined && Number(body.version) !== contract.version) {
      throw new ConflictException(
        'Rate contract changed concurrently; refresh before saving',
      );
    }
    if (body.title !== undefined) {
      contract.title = requireString(body.title, 'title', { min: 2, max: 250 });
    }
    if (body.end_date !== undefined) {
      const nextEnd = requireDate(body.end_date, 'end_date')
        .toISOString()
        .slice(0, 10);
      if (nextEnd <= contract.start_date) {
        throw new BadRequestException('end_date must be after start_date');
      }
      contract.end_date = nextEnd;
    }
    if (body.committed_amount !== undefined) {
      const ceiling = requireNumber(body.committed_amount, 'committed_amount', {
        required: true,
        min: 0.01,
        max: 1_000_000_000,
      })!;
      if (ceiling + 0.005 < Number(contract.consumed_amount || 0)) {
        throw new ConflictException(
          `committed_amount cannot be below consumed amount (${contract.consumed_amount})`,
        );
      }
      contract.committed_amount = Number(ceiling.toFixed(2));
    }
    if (body.payment_terms !== undefined) {
      contract.payment_terms = body.payment_terms?.trim()?.slice(0, 120) || null;
    }
    if (body.incoterms !== undefined) {
      contract.incoterms = body.incoterms?.trim()?.slice(0, 50) || null;
    }
    if (body.notes !== undefined) {
      contract.notes = String(body.notes || '').trim();
    }
    if (Array.isArray(body.items) && body.items.length > 0) {
      contract.items = body.items.slice(0, 200).map((line, index) => ({
        sku: requireString(line?.sku, `items[${index}].sku`, {
          min: 1,
          max: 100,
        }),
        component_name: requireString(
          line?.component_name,
          `items[${index}].component_name`,
          { min: 1, max: 300 },
        ),
        unit: String(line?.unit || 'units').trim().slice(0, 40) || 'units',
        contracted_unit_price: Number(
          requireNumber(
            line?.contracted_unit_price,
            `items[${index}].contracted_unit_price`,
            { required: true, min: 0.01, max: 1_000_000_000 },
          )!.toFixed(2),
        ),
        ...(line?.min_order_qty !== undefined
          ? {
              min_order_qty: Math.round(
                requireNumber(
                  line.min_order_qty,
                  `items[${index}].min_order_qty`,
                  { min: 1 },
                )!,
              ),
            }
          : {}),
        ...(line?.max_order_qty !== undefined
          ? {
              max_order_qty: Math.round(
                requireNumber(
                  line.max_order_qty,
                  `items[${index}].max_order_qty`,
                  { min: 1 },
                )!,
              ),
            }
          : {}),
        ...(line?.lead_time_days !== undefined
          ? {
              lead_time_days: Math.max(
                0,
                Math.round(Number(line.lead_time_days)),
              ),
            }
          : {}),
      }));
    }
    contract.version += 1;
    const saved = await repo.save(contract);
    await this.audit(
      orgId,
      actorId,
      'rate_contract.update',
      'rate_contract',
      saved.id,
      { version: saved.version },
    );
    return saved;
  }

  async updateRateContractStatus(
    orgId: string,
    id: string,
    status: RateContractStatus,
    actorId?: string,
  ): Promise<RateContract> {
    if (!RATE_CONTRACT_STATUSES.includes(status)) {
      throw new BadRequestException(`Invalid rate contract status: ${status}`);
    }
    const repo = this.dataSource.getRepository(RateContract);
    const contract = await repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Rate contract not found');
    if (contract.status === 'terminated' && status !== 'terminated') {
      throw new ConflictException('Terminated contracts cannot be reopened');
    }
    contract.status = status;
    contract.version += 1;
    const saved = await repo.save(contract);
    await this.audit(
      orgId,
      actorId,
      'rate_contract.status_update',
      'rate_contract',
      saved.id,
      { status },
    );
    return saved;
  }

  async createPoFromRateContract(
    orgId: string,
    contractId: string,
    body: {
      delivery_date?: string;
      notes?: string;
      lines: Array<{ sku: string; quantity: number }>;
    },
    actorId?: string,
  ): Promise<{ contract: RateContract; purchase_order: PurchaseOrder }> {
    if (!Array.isArray(body?.lines) || body.lines.length === 0) {
      throw new BadRequestException('Select at least one contracted item');
    }
    const useLock = this.dataSource.options.type === 'postgres';
    return this.dataSource.transaction(async (manager) => {
      const contractRepo = manager.getRepository(RateContract);
      const poRepo = manager.getRepository(PurchaseOrder);
      const itemRepo = manager.getRepository(OrderItem);
      const contract = await contractRepo.findOne({
        where: { id: contractId, organization_id: orgId },
        ...(useLock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      if (!contract) throw new NotFoundException('Rate contract not found');
      if (contract.status !== 'active') {
        throw new ConflictException(
          `Only active rate contracts can issue purchase orders (current status: ${contract.status})`,
        );
      }
      const today = new Date().toISOString().slice(0, 10);
      if (today < contract.start_date || today > contract.end_date) {
        throw new ConflictException(
          `Rate contract is only valid from ${contract.start_date} to ${contract.end_date}`,
        );
      }
      const lineMap = new Map(
        (contract.items || []).map((item) => [item.sku.toLowerCase(), item]),
      );
      const orderLines: Array<{
        component_name: string;
        quantity: number;
        unit_price: number;
        total_price: number;
        lead_time_days?: number;
      }> = [];
      let orderTotal = 0;

      for (const reqLine of body.lines) {
        const sku = String(reqLine?.sku || '').trim();
        const contracted = lineMap.get(sku.toLowerCase());
        if (!contracted) {
          throw new BadRequestException(
            `SKU ${sku || '(blank)'} is not covered by contract ${contract.contract_number}`,
          );
        }
        const qty = Math.round(
          requireNumber(reqLine?.quantity, `quantity for ${sku}`, {
            required: true,
            min: 1,
            max: 1_000_000,
          }),
        );
        if (
          contracted.min_order_qty !== undefined &&
          qty < contracted.min_order_qty
        ) {
          throw new BadRequestException(
            `Quantity for ${contracted.sku} must be at least ${contracted.min_order_qty}`,
          );
        }
        if (
          contracted.max_order_qty !== undefined &&
          qty > contracted.max_order_qty
        ) {
          throw new BadRequestException(
            `Quantity for ${contracted.sku} cannot exceed ${contracted.max_order_qty}`,
          );
        }
        const lineTotal = Number(
          (qty * Number(contracted.contracted_unit_price)).toFixed(2),
        );
        orderTotal += lineTotal;
        orderLines.push({
          component_name: `${contracted.sku} — ${contracted.component_name}`.slice(
            0,
            300,
          ),
          quantity: qty,
          unit_price: Number(contracted.contracted_unit_price),
          total_price: lineTotal,
          lead_time_days: contracted.lead_time_days,
        });
      }

      orderTotal = Number(orderTotal.toFixed(2));
      const committed = Number(contract.committed_amount || 0);
      const consumed = Number(contract.consumed_amount || 0);
      if (consumed + orderTotal > committed + 0.005) {
        throw new ConflictException(
          `Order total (${contract.currency} ${orderTotal.toFixed(2)}) exceeds remaining contract ceiling (${contract.currency} ${Math.max(0, committed - consumed).toFixed(2)})`,
        );
      }

      const deliveryDate = optionalDate(body?.delivery_date, 'delivery_date');
      const poNumber = `PO-RC-${contract.contract_number.replace(/[^A-Za-z0-9]/g, '').slice(-6)}-${Date.now().toString().slice(-4)}`;
      const savedPo = (await poRepo.save(
        poRepo.create({
          organization_id: orgId,
          po_number: poNumber,
          status: 'acknowledged',
          total_amount: orderTotal,
          currency: contract.currency || 'INR',
          supplier_id: contract.supplier_id || null,
          supplier_name: contract.supplier_name,
          payment_terms: contract.payment_terms || undefined,
          incoterms: contract.incoterms || undefined,
          po_type: 'contract',
          delivery_date: deliveryDate
            ? deliveryDate.toISOString().slice(0, 10)
            : undefined,
          notes:
            body?.notes?.trim() ||
            `Issued against Rate Contract ${contract.contract_number} (${contract.title})`,
          tax_details: {
            subtotal: orderTotal,
            shipping_cost: 0,
            tax_amount: 0,
            discounts: 0,
            contract_number: contract.contract_number,
          },
        } as any),
      )) as unknown as PurchaseOrder;
      const savedItems = await itemRepo.save(
        orderLines.map((line) =>
          itemRepo.create({
            purchase_order_id: savedPo.id,
            component_name: line.component_name,
            quantity: line.quantity,
            unit_price: line.unit_price,
            total_price: line.total_price,
            lead_time_days: line.lead_time_days,
            status: 'pending',
          }),
        ),
      );
      savedPo.order_items = savedItems;

      contract.consumed_amount = Number((consumed + orderTotal).toFixed(2));
      contract.version += 1;
      const savedContract = await contractRepo.save(contract);

      await this.audit(
        orgId,
        actorId,
        'rate_contract.release_po',
        'rate_contract',
        contract.id,
        {
          contract_number: contract.contract_number,
          po_id: savedPo.id,
          po_number: savedPo.po_number,
          amount: orderTotal,
        },
      );

      await this.webhooks?.dispatchEvent(orgId, 'rate_contract.released', {
        contract_id: savedContract.id,
        contract_number: savedContract.contract_number,
        po_id: savedPo.id,
        po_number: savedPo.po_number,
        amount: orderTotal,
        currency: savedPo.currency,
      });

      return { contract: savedContract, purchase_order: savedPo };
    });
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
