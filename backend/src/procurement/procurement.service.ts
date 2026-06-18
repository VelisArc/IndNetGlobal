import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Not } from 'typeorm';
import { AuditService } from '../audit/audit.service';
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
import { NotificationService } from '../notifications/services/notification.service';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { Organization } from '../iam/entities/organization.entity';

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
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Blueprint Operations
  // ============================================================

  async createBlueprint(
    orgId: string,
    dto: CreateBlueprintDto,
    actorId?: string,
  ): Promise<Blueprint> {
    const blueprint = this.blueprintRepo.create({
      ...dto,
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
    Object.assign(bp, dto);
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

  async getBomItems(blueprintId: string): Promise<BlueprintItem[]> {
    return this.blueprintItemRepo.find({
      where: { blueprint_id: blueprintId },
      order: { sort_order: 'ASC' },
      relations: ['supplier_matches'],
    });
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

    const match = this.supplierMatchRepo.create({
      ...dto,
      bom_item_id: bomItemId,
      role: dto.role || 'primary',
      status: 'active',
    });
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

  async getSupplierMatches(bomItemId: string): Promise<SupplierProductMatch[]> {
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

  async submitQuote(
    orgId: string,
    dto: SubmitQuoteDto,
    actorId?: string,
  ): Promise<Quote> {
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

    // Verify supplier profile exists and belongs to the calling organization (the seller)
    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: dto.supplier_profile_id },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier profile not found');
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

    const totalAmount =
      dto.total_amount ||
      (dto.line_items || []).reduce(
        (sum, line) =>
          sum + Number(line.quantity || 0) * Number(line.unit_price || 0),
        0,
      );

    const { line_items, ...restDto } = dto;
    const quote = this.quoteRepo.create({
      ...restDto,
      supplier_profile_id: supplier.id,
      quote_request_id: rfq ? rfq.id : null,
      inquiry_id: inquiry ? inquiry.id : null,
      organization_id: orgId,
      status: dto.status || 'submitted',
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
    const quotes = await this.quoteRepo
      .createQueryBuilder('quote')
      .leftJoinAndSelect('quote.line_items', 'line_items')
      .leftJoinAndSelect('quote.quote_request', 'quote_request')
      .where('quote.organization_id = :orgId', { orgId })
      .orWhere('quote_request.organization_id = :orgId', { orgId })
      .getMany();

    const inquiryQuotes = await this.quoteRepo
      .createQueryBuilder('quote')
      .leftJoinAndSelect('quote.line_items', 'line_items')
      .where('quote.inquiry_id IS NOT NULL')
      .andWhere(
        (qb) =>
          'EXISTS ' +
          qb
            .subQuery()
            .select('i.id')
            .from(Inquiry, 'i')
            .where('i.id = quote.inquiry_id')
            .andWhere('(i.buyer_org_id = :orgId OR i.supplier_org_id = :orgId)')
            .getQuery(),
      )
      .setParameter('orgId', orgId)
      .getMany();

    const filteredInquiryQuotes: Quote[] = [];
    if (inquiryQuotes.length > 0) {
      const inquiryIds = inquiryQuotes.map((q) => q.inquiry_id).filter(Boolean);
      const inquiries = await this.inquiryRepo.find({
        where: { id: In(inquiryIds) },
      });
      const inquiryMap = new Map(inquiries.map((inq) => [inq.id, inq]));

      for (const q of quotes) {
        if (q.inquiry_id && inquiryMap.has(q.inquiry_id)) {
          (q as any).inquiry = inquiryMap.get(q.inquiry_id);
        }
      }

      for (const q of inquiryQuotes) {
        if (inquiryMap.has(q.inquiry_id)) {
          if (!quotes.some((existing) => existing.id === q.id)) {
            (q as any).inquiry = inquiryMap.get(q.inquiry_id);
            filteredInquiryQuotes.push(q);
          }
        }
      }
    }

    const allQuotes = [...quotes, ...filteredInquiryQuotes].sort(
      (a, b) => b.created_at.getTime() - a.created_at.getTime(),
    );

    const supplierIds = Array.from(
      new Set(allQuotes.map((q) => q.supplier_profile_id)),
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

    if (dto.shipping_cost !== undefined)
      quote.shipping_cost = dto.shipping_cost;
    if (dto.tax_amount !== undefined) quote.tax_amount = dto.tax_amount;
    if (dto.discounts !== undefined) quote.discounts = dto.discounts;
    if (dto.notes !== undefined) quote.notes = dto.notes;

    if (dto.line_items && Array.isArray(dto.line_items)) {
      for (const lineDto of dto.line_items) {
        const item = quote.line_items.find((li) => li.id === lineDto.id);
        if (item) {
          if (lineDto.quantity !== undefined) {
            item.quantity = lineDto.quantity;
          }
          if (lineDto.unit_price !== undefined) {
            item.unit_price = lineDto.unit_price;
          }
          item.total_price = Number(item.unit_price) * Number(item.quantity);
          if (lineDto.lead_time_days !== undefined) {
            item.lead_time_days = lineDto.lead_time_days;
          }
          await this.quoteLineItemRepo.save(item);
        }
      }
    }

    // Recalculate total_amount
    quote.total_amount = quote.line_items.reduce(
      (sum, item) => sum + Number(item.total_price || 0),
      0,
    );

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
    const approval = await this.approvalRepo.findOne({
      where: { id: approvalId, organization_id: orgId },
    });
    if (!approval) throw new NotFoundException('Approval not found');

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
          po.status = 'rejected';
          po.rejection_reason = dto.comment || 'Rejected by approval workflow';
          await this.poRepo.save(po);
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
    const policy = this.approvalPolicyRepo.create({
      ...data,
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

    // Check if any active approval policies apply to this PO value
    let requiresApproval = false;
    let matchingPolicy: ApprovalPolicy | null = null;
    try {
      const policies = await this.getApprovalPolicies(orgId);
      const poAmount = Number(quote.total_amount || 0);
      for (const policy of policies) {
        const rules = policy.rules;
        const min = Number(rules?.min_amount ?? 0);
        const max = Number(rules?.max_amount ?? Infinity);
        if (poAmount >= min && poAmount <= max) {
          requiresApproval = true;
          matchingPolicy = policy;
          break;
        }
      }
    } catch (err) {
      this.logger.error(`Error checking approval policies: ${err.message}`);
    }

    const initialStatus = requiresApproval
      ? 'pending_approval'
      : dto.status || 'pending_acknowledgement';

    const subtotal = Number(quote.total_amount) || 0;
    const shippingCost = Number(quote.shipping_cost) || 0;
    const taxAmount = Number(quote.tax_amount) || 0;
    const discounts = Number(quote.discounts) || 0;
    const calculatedTotal = subtotal + shippingCost + taxAmount - discounts;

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
    } as any);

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
    const saved = (await this.poRepo.save(po)) as unknown as PurchaseOrder;

    await this.audit(orgId, actorId, 'po.create', 'purchase_order', saved.id, {
      quote_id: dto.quote_id,
      requires_approval: requiresApproval,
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

  private async generatePoNumber(orgId: string): Promise<string> {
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
    return `${prefix}-${String(nextNum).padStart(5, '0')}`;
  }

  async listPos(orgId: string): Promise<PurchaseOrder[]> {
    return this.poRepo.find({
      where: { organization_id: orgId },
      relations: ['order_items'],
      order: { created_at: 'DESC' },
    });
  }

  async getPoDetails(orgId: string, poId: string): Promise<PurchaseOrder> {
    const po = await this.poRepo.findOne({
      where: { id: poId, organization_id: orgId },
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
    Object.assign(po, dto);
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
    const item = this.shipmentItemRepo.create({
      ...data,
      shipment_id: shipmentId,
    });
    const saved = await this.shipmentItemRepo.save(item);
    return saved;
  }

  async getShipments(orgId: string, poId?: string): Promise<Shipment[]> {
    const where: any = { organization_id: orgId };
    if (poId) where.purchase_order_id = poId;
    return this.shipmentRepo.find({
      where,
      relations: ['purchaseOrder'],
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
    const delivery = this.deliveryRepo.create({
      ...data,
      status: 'received',
      received_at: new Date(),
    } as any);
    const saved = (await this.deliveryRepo.save(
      delivery,
    )) as unknown as Delivery;

    // Update PO status
    const po = await this.poRepo.findOne({
      where: { id: data.purchase_order_id },
    });
    if (po) {
      po.status = 'received';
      await this.poRepo.save(po);
    }

    await this.audit(
      orgId,
      actorId,
      'delivery.record',
      'delivery',
      saved.id,
      data,
    );
    return saved;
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
    const budget = this.budgetRepo.create({
      ...data,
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

  async listSuppliers(orgId: string): Promise<SupplierProfile[]> {
    return this.supplierProfileRepo
      .createQueryBuilder('supplier')
      .where('supplier.org_id != :orgId', { orgId })
      .andWhere(
        '(supplier.is_blacklisted = :blocked OR supplier.is_blacklisted IS NULL)',
        {
          blocked: false,
        },
      )
      .orderBy('supplier.trust_score', 'DESC')
      .addOrderBy('supplier.created_at', 'DESC')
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
    Object.assign(b, dto);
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
    const cc = this.costCenterRepo.create({ ...data, organization_id: orgId });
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
    const po = this.poRepo.create({
      ...data,
      organization_id: orgId,
      status: 'open',
      type: 'blanket',
      po_number: data.po_number || `BLK-${Date.now()}`,
      committed_value: data.total_committed_value,
      consumed_value: 0,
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
    const blanket = await this.poRepo.findOne({
      where: { id: blanketPoId, organization_id: orgId },
    });
    if (!blanket) throw new NotFoundException('Blanket PO not found');
    if (blanket.status !== 'open')
      throw new BadRequestException('Blanket PO is not open');
    const remaining =
      Number(blanket.committed_value) - Number(blanket.consumed_value);
    if (data.release_amount > remaining)
      throw new BadRequestException(
        `Release amount ${data.release_amount} exceeds remaining committed value ${remaining}`,
      );
    const releasePo = this.poRepo.create({
      organization_id: orgId,
      status: 'released',
      type: 'release',
      po_number: `REL-${blanket.po_number}-${Date.now()}`,
      parent_po_id: blanket.id,
      total_amount: data.release_amount,
      currency: blanket.currency,
      payment_terms: blanket.payment_terms,
      notes: data.notes,
    } as any);
    const savedRelease = (await this.poRepo.save(
      releasePo,
    )) as unknown as PurchaseOrder;
    blanket.consumed_value =
      Number(blanket.consumed_value) + data.release_amount;
    if (Number(blanket.consumed_value) >= Number(blanket.committed_value))
      blanket.status = 'closed';
    await this.poRepo.save(blanket);
    await this.audit(
      orgId,
      actorId,
      'po.blanket.release',
      'purchase_order',
      savedRelease.id,
      { parent: blanket.id, amount: data.release_amount },
    );
    return {
      release_po: savedRelease,
      remaining_committed: remaining - data.release_amount,
    };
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
    invoice?: any;
  }> {
    const po = await this.getPoDetails(orgId, poId);
    const deliveries = await this.deliveryRepo.find({
      where: { purchase_order_id: poId },
    });
    const discrepancies: any[] = [];
    let matched = true;
    for (const item of po.order_items) {
      const totalReceived = deliveries.reduce((sum, d) => {
        const items = d.items_received;
        if (!Array.isArray(items)) return sum;
        const r = items.find((i: any) => i.order_item_id === item.id);
        return sum + (r ? Number(r.quantity_received) : 0);
      }, 0);
      if (totalReceived < Number(item.quantity)) {
        matched = false;
        discrepancies.push({
          type: 'UNDER_RECEIPT',
          order_item_id: item.id,
          ordered: item.quantity,
          received: totalReceived,
          variance: Number(item.quantity) - totalReceived,
        });
      }
    }
    await this.audit(
      orgId,
      actorId,
      'po.three_way_match',
      'purchase_order',
      poId,
      { matched, discrepancy_count: discrepancies.length },
    );
    return { matched, discrepancies, po, receipt: deliveries };
  }

  // ============================================================
  // Supplier Scorecard (time-series)
  // ============================================================

  async getSupplierScorecard(orgId: string, supplierId: string): Promise<any> {
    const matches = await this.supplierMatchRepo.find({
      where: { supplier_profile_id: supplierId },
    });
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
    const supplier = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    return {
      supplier_id: supplierId,
      supplier_name: supplier?.description || supplierId,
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
  ): Promise<SupplierProfile> {
    const sp = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    if (!sp) throw new NotFoundException('Supplier not found');
    sp.is_blacklisted = true;
    sp.blacklist_reason = reason;
    const saved = await this.supplierProfileRepo.save(sp);
    await this.supplierMatchRepo.update(
      { supplier_profile_id: supplierId },
      { status: 'blacklisted' },
    );
    await this.audit(
      orgId,
      actorId,
      'supplier.blacklist',
      'supplier',
      supplierId,
      { reason },
    );
    return saved;
  }

  async unblacklistSupplier(
    orgId: string,
    supplierId: string,
    actorId?: string,
  ): Promise<SupplierProfile> {
    const sp = await this.supplierProfileRepo.findOne({
      where: { id: supplierId },
    });
    if (!sp) throw new NotFoundException('Supplier not found');
    sp.is_blacklisted = false;
    sp.blacklist_reason = null;
    const saved = await this.supplierProfileRepo.save(sp);
    await this.audit(
      orgId,
      actorId,
      'supplier.unblacklist',
      'supplier',
      supplierId,
    );
    return saved;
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
    const po = await this.getPoDetails(orgId, poId);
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
    const pos = await this.poRepo.find({
      where: { id: In(poIds), organization_id: orgId },
    });
    if (pos.length === 0) return { updated: 0 };
    const invalidPos = pos.filter(
      (po) => !(this.ALLOWED_PO_TRANSITIONS[po.status] || []).includes(status),
    );
    if (invalidPos.length > 0) {
      throw new BadRequestException(
        `Cannot transition PO(s) ${invalidPos.map((p) => p.po_number).join(', ')} from status '${invalidPos[0].status}' to '${status}'`,
      );
    }
    const result = await this.poRepo
      .createQueryBuilder()
      .update()
      .set({ status })
      .where('id IN (:...poIds)', { poIds })
      .andWhere('organization_id = :orgId', { orgId })
      .execute();
    await this.audit(
      orgId,
      actorId,
      'po.bulk_status',
      'purchase_order',
      poIds.join(','),
      { status },
    );
    return { updated: result.affected || 0 };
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
