import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import {
  PurchaseRequisition,
  PurchaseRequisitionItem,
  RequisitionPriority,
  RequisitionStatus,
} from './entities/requisition.entity';
import {
  APPROVAL_SLA_HOURS,
  averageApprovalHours,
  buildPrNumber,
  canTransition,
  computeEstimatedTotal,
  computeItemTotal,
  isApprovalOverdue,
  round2,
  summarizeRequisitions,
} from './requisition-math.util';
import {
  optionalDate,
  parsePagination,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

export interface RequisitionActor {
  id: string;
  organization_id: string;
  role?: string;
  name?: string;
}

export interface RequisitionLineInput {
  description: string;
  sku?: string;
  quantity: number;
  unit?: string;
  estimated_unit_price?: number;
  needed_by?: string;
  notes?: string;
}

export interface CreateRequisitionInput {
  title: string;
  description?: string;
  department?: string;
  priority?: string;
  currency?: string;
  needed_by?: string;
  suggested_supplier_id?: string;
  suggested_supplier_name?: string;
  notes?: string;
  items: RequisitionLineInput[];
}

const PRIORITIES: RequisitionPriority[] = ['low', 'normal', 'high', 'urgent'];
const MAX_LINES = 100;

@Injectable()
export class RequisitionService {
  private readonly logger = new Logger(RequisitionService.name);

  constructor(
    @InjectRepository(PurchaseRequisition)
    private readonly repo: Repository<PurchaseRequisition>,
    @InjectRepository(PurchaseRequisitionItem)
    private readonly itemRepo: Repository<PurchaseRequisitionItem>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly poItemRepo: Repository<OrderItem>,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------
  // Creation & editing
  // ---------------------------------------------------------------

  private cleanLines(items: RequisitionLineInput[]): Array<{
    description: string;
    sku: string | null;
    quantity: number;
    unit: string | null;
    estimated_unit_price: number;
    estimated_total: number;
    needed_by: string | null;
    notes: string | null;
  }> {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('At least one line item is required');
    }
    if (items.length > MAX_LINES) {
      throw new BadRequestException(`Maximum ${MAX_LINES} line items per requisition`);
    }
    return items.map((row, idx) => {
      const label = `items[${idx}]`;
      const description = requireString(row?.description, `${label}.description`, {
        required: true,
        min: 2,
        max: 300,
      })!;
      const quantity = requireNumber(row?.quantity, `${label}.quantity`, {
        required: true,
        min: 0.0001,
        max: 1_000_000_000,
      });
      const price = requireNumber(row?.estimated_unit_price ?? 0, `${label}.estimated_unit_price`, {
        min: 0,
        max: 1_000_000_000_000,
      });
      const neededBy = row?.needed_by
        ? optionalDate(row.needed_by, `${label}.needed_by`)
        : undefined;
      return {
        description,
        sku: row?.sku ? String(row.sku).slice(0, 100) : null,
        quantity,
        unit: row?.unit ? String(row.unit).slice(0, 30) : null,
        estimated_unit_price: price,
        estimated_total: computeItemTotal(quantity, price),
        needed_by: neededBy ? neededBy.toISOString().slice(0, 10) : null,
        notes: row?.notes ? String(row.notes).slice(0, 1000) : null,
      };
    });
  }

  async create(actor: RequisitionActor, input: CreateRequisitionInput) {
    requireFields(input, ['title', 'items'], 'requisition');
    const title = requireString(input.title, 'title', { required: true, min: 2, max: 255 })!;
    const priority = (input.priority || 'normal') as string;
    if (!PRIORITIES.includes(priority as RequisitionPriority)) {
      throw new BadRequestException(
        `priority must be one of: ${PRIORITIES.join(', ')}`,
      );
    }
    const currency = (input.currency || 'INR').slice(0, 10).toUpperCase();
    const neededBy = input.needed_by
      ? optionalDate(input.needed_by, 'needed_by')
      : undefined;
    if (neededBy && neededBy.getTime() < Date.now() - 86_400_000) {
      throw new BadRequestException('needed_by cannot be in the past');
    }
    const lines = this.cleanLines(input.items);
    const estimatedTotal = computeEstimatedTotal(lines);

    const requisition = await this.dataSource.transaction(async (manager) => {
      const pr = manager.create(PurchaseRequisition, {
        organization_id: actor.organization_id,
        pr_number: await this.generatePrNumber(manager, actor.organization_id),
        title,
        description: input.description ? String(input.description).slice(0, 4000) : null,
        requester_id: actor.id,
        requester_name: actor.name || null,
        department: input.department ? String(input.department).slice(0, 100) : null,
        priority: priority as RequisitionPriority,
        status: 'draft',
        currency,
        estimated_total: estimatedTotal,
        needed_by: neededBy ? neededBy.toISOString().slice(0, 10) : null,
        suggested_supplier_id: input.suggested_supplier_id || null,
        suggested_supplier_name: input.suggested_supplier_name
          ? String(input.suggested_supplier_name).slice(0, 300)
          : null,
        notes: input.notes ? String(input.notes).slice(0, 4000) : null,
      });
      const saved = await manager.save(pr);
      const items = await manager.save(
        lines.map((line) =>
          manager.create(PurchaseRequisitionItem, {
            requisition_id: saved.id,
            ...line,
          }),
        ),
      );
      saved.items = items;
      return saved;
    });

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'requisition.created',
      resource_type: 'purchase_requisition',
      resource_id: requisition.id,
      metadata: { pr_number: requisition.pr_number, estimated_total: estimatedTotal, lines: lines.length },
    });
    await this.webhooks.dispatchEvent(actor.organization_id, 'requisition.created', {
      requisition_id: requisition.id,
      pr_number: requisition.pr_number,
      estimated_total: estimatedTotal,
    });
    return requisition;
  }

  async update(actor: RequisitionActor, id: string, input: Partial<CreateRequisitionInput>) {
    const req = await this.get(actor.organization_id, id);
    if (req.status !== 'draft') {
      throw new ConflictException('Only draft requisitions can be edited');
    }
    if (input.title !== undefined) {
      req.title = requireString(input.title, 'title', { required: true, min: 2, max: 255 })!;
    }
    if (input.description !== undefined) {
      req.description = input.description ? String(input.description).slice(0, 4000) : null;
    }
    if (input.department !== undefined) {
      req.department = input.department ? String(input.department).slice(0, 100) : null;
    }
    if (input.priority !== undefined) {
      if (!PRIORITIES.includes(input.priority as RequisitionPriority)) {
        throw new BadRequestException(`priority must be one of: ${PRIORITIES.join(', ')}`);
      }
      req.priority = input.priority as RequisitionPriority;
    }
    if (input.needed_by !== undefined) {
      const d = input.needed_by ? optionalDate(input.needed_by, 'needed_by') : undefined;
      req.needed_by = d ? d.toISOString().slice(0, 10) : null;
    }
    if (input.notes !== undefined) {
      req.notes = input.notes ? String(input.notes).slice(0, 4000) : null;
    }
    if (input.suggested_supplier_name !== undefined) {
      req.suggested_supplier_name = input.suggested_supplier_name
        ? String(input.suggested_supplier_name).slice(0, 300)
        : null;
    }
    if (input.items !== undefined) {
      const lines = this.cleanLines(input.items);
      await this.itemRepo.delete({ requisition_id: req.id });
      req.items = await this.itemRepo.save(
        lines.map((line) =>
          this.itemRepo.create({ requisition_id: req.id, ...line }),
        ),
      );
      req.estimated_total = computeEstimatedTotal(lines);
    }
    const saved = await this.repo.save(req);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'requisition.updated',
      resource_type: 'purchase_requisition',
      resource_id: id,
    });
    return saved;
  }

  // ---------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------

  private async transition(
    actor: RequisitionActor,
    id: string,
    to: RequisitionStatus,
    event: string,
    extra: Partial<PurchaseRequisition> = {},
  ) {
    const req = await this.get(actor.organization_id, id);
    const from = req.status;
    if (!canTransition(from, to)) {
      throw new ConflictException(
        `Cannot transition requisition from "${from}" to "${to}"`,
      );
    }
    Object.assign(req, extra);
    const saved = await this.repo.save(req);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: event,
      resource_type: 'purchase_requisition',
      resource_id: id,
      metadata: { from, to },
    });
    await this.webhooks.dispatchEvent(actor.organization_id, event, {
      requisition_id: id,
      pr_number: saved.pr_number,
      from,
      to,
    });
    return saved;
  }

  async submit(actor: RequisitionActor, id: string) {
    const req = await this.get(actor.organization_id, id);
    if (!req.items?.length) {
      const items = await this.itemRepo.find({ where: { requisition_id: id } });
      if (!items.length) throw new BadRequestException('Cannot submit a requisition without line items');
    }
    return this.transition(actor, id, 'submitted', 'requisition.submitted', {
      submitted_at: new Date(),
    });
  }

  async startReview(actor: RequisitionActor, id: string) {
    return this.transition(actor, id, 'under_review', 'requisition.under_review', {
      reviewed_by: actor.id,
      reviewed_at: new Date(),
    });
  }

  async approve(actor: RequisitionActor, id: string, note?: string) {
    const req = await this.get(actor.organization_id, id);
    if (req.requester_id === actor.id) {
      throw new ForbiddenException('You cannot approve your own requisition');
    }
    return this.transition(actor, id, 'approved', 'requisition.approved', {
      reviewed_by: actor.id,
      reviewed_at: new Date(),
      review_note: note ? String(note).slice(0, 1000) : req.review_note,
    });
  }

  async reject(actor: RequisitionActor, id: string, note?: string) {
    const req = await this.get(actor.organization_id, id);
    if (req.requester_id === actor.id) {
      throw new ForbiddenException('You cannot reject your own requisition');
    }
    if (!note || !String(note).trim()) {
      throw new BadRequestException('A rejection reason is required');
    }
    return this.transition(actor, id, 'rejected', 'requisition.rejected', {
      reviewed_by: actor.id,
      reviewed_at: new Date(),
      review_note: String(note).slice(0, 1000),
    });
  }

  async cancel(actor: RequisitionActor, id: string) {
    return this.transition(actor, id, 'cancelled', 'requisition.cancelled');
  }

  /**
   * Convert an approved requisition into a purchase order atomically. The PO
   * is created in draft status with traceability back to the requisition, and
   * each requisition line is marked ordered with its PO line id.
   */
  async convertToPo(
    actor: RequisitionActor,
    id: string,
    input: {
      supplier_id?: string;
      supplier_name?: string;
      delivery_date?: string;
      payment_terms?: string;
      notes?: string;
    } = {},
  ) {
    const req = await this.get(actor.organization_id, id, true);
    if (req.status !== 'approved') {
      throw new ConflictException('Only approved requisitions can be converted to a PO');
    }

    const supplierName =
      (input.supplier_name || req.suggested_supplier_name || '').trim() || 'Requisition Supplier';
    const supplierId = input.supplier_id || req.suggested_supplier_id || null;
    const deliveryDate = input.delivery_date
      ? optionalDate(input.delivery_date, 'delivery_date')
      : req.needed_by
        ? new Date(req.needed_by)
        : undefined;

    const { po, savedReq } = await this.dataSource.transaction(async (manager) => {
      const poRepo = manager.getRepository(PurchaseOrder);
      const poItemRepo = manager.getRepository(OrderItem);
      const reqRepo = manager.getRepository(PurchaseRequisition);
      const lineRepo = manager.getRepository(PurchaseRequisitionItem);

      const poNumber = `PO-${req.pr_number}`.slice(0, 100);
      const exists = await poRepo.findOne({
        where: { organization_id: actor.organization_id, po_number: poNumber },
      });
      if (exists) {
        throw new ConflictException(
          `A PO with number ${poNumber} already exists for this requisition`,
        );
      }

      const total = computeEstimatedTotal(
        req.items.map((i) => ({
          quantity: Number(i.quantity),
          estimated_unit_price: Number(i.estimated_unit_price),
        })),
      );

      // `manager.create(EntityClass, plain)` uses the EntityManager overload that
      // returns a single entity. `Repository.create` only accepts one argument,
      // and its array overload would type `po` as `PurchaseOrder[]`.
      const po = await poRepo.save(
        manager.create(PurchaseOrder, {
          organization_id: actor.organization_id,
          po_number: poNumber,
          status: 'draft',
          total_amount: total,
          currency: req.currency,
          supplier_id: supplierId,
          supplier_name: supplierName,
          payment_terms: input.payment_terms ? String(input.payment_terms).slice(0, 100) : null,
          delivery_date: deliveryDate ? deliveryDate.toISOString().slice(0, 10) : null,
          po_type: 'standard',
          notes: (input.notes ? String(input.notes).slice(0, 2000) : '') ||
            `Created from requisition ${req.pr_number}`,
          tax_details: {
            subtotal: total,
            shipping_cost: 0,
            tax_amount: 0,
            discounts: 0,
          },
        }),
      );

      for (const line of req.items) {
        const poItem = await poItemRepo.save(
          manager.create(OrderItem, {
            purchase_order_id: po.id,
            component_name: line.sku
              ? `${line.sku} - ${line.description}`.slice(0, 300)
              : line.description.slice(0, 300),
            quantity: Math.round(Number(line.quantity)),
            unit_price: Number(line.estimated_unit_price),
            total_price: Number(line.estimated_total),
            status: 'pending',
          }),
        );
        line.status = 'ordered';
        line.purchase_order_item_id = poItem.id;
      }
      await lineRepo.save(req.items);

      const fresh = await reqRepo.findOne({ where: { id: req.id } });
      if (!fresh) throw new NotFoundException('Requisition no longer exists');
      fresh.status = 'converted';
      fresh.purchase_order_id = po.id;
      fresh.converted_at = new Date();
      fresh.converted_by = actor.id;
      const savedReq = await reqRepo.save(fresh);
      return { po, savedReq };
    });

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'requisition.converted',
      resource_type: 'purchase_requisition',
      resource_id: id,
      metadata: { pr_number: savedReq.pr_number, po_id: po.id, po_number: po.po_number },
    });
    await this.webhooks.dispatchEvent(actor.organization_id, 'requisition.converted', {
      requisition_id: id,
      pr_number: savedReq.pr_number,
      po_id: po.id,
      po_number: po.po_number,
      total_amount: Number(po.total_amount),
    });
    return { requisition: savedReq, purchase_order: po };
  }

  // ---------------------------------------------------------------
  // Queries
  // ---------------------------------------------------------------

  async get(organizationId: string, id: string, withItems = true) {
    const req = await this.repo.findOne({
      where: { id, organization_id: organizationId },
      relations: withItems ? ['items'] : [],
    });
    if (!req) throw new NotFoundException('Requisition not found');
    return req;
  }

  async list(
    organizationId: string,
    filters: {
      status?: string;
      priority?: string;
      department?: string;
      requester_id?: string;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );
    const qb = this.repo
      .createQueryBuilder('pr')
      .leftJoinAndSelect('pr.items', 'item')
      .where('pr.organization_id = :org', { org: organizationId });
    if (filters.status) qb.andWhere('pr.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('pr.priority = :priority', { priority: filters.priority });
    if (filters.department)
      qb.andWhere('pr.department = :dept', { dept: filters.department });
    if (filters.requester_id)
      qb.andWhere('pr.requester_id = :requester', { requester: filters.requester_id });
    if (filters.q) {
      qb.andWhere('(pr.title ILIKE :q OR pr.pr_number ILIKE :q)', {
        q: `%${String(filters.q).slice(0, 100)}%`,
      });
    }
    qb.orderBy('pr.created_at', 'DESC').skip(window.skip).take(window.take);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page: window.page, limit: window.limit };
  }

  async summary(organizationId: string) {
    const rows = await this.repo.find({
      where: { organization_id: organizationId },
      select: ['status', 'priority', 'estimated_total', 'submitted_at', 'reviewed_at'],
    } as any);
    const base = summarizeRequisitions(
      rows.map((r) => ({
        status: r.status,
        priority: r.priority,
        estimated_total: Number(r.estimated_total),
      })),
    );
    const now = new Date();
    const overdue = rows.filter((r) =>
      isApprovalOverdue(r.status, r.priority, r.submitted_at as any, now),
    ).length;
    const reviewed = rows.filter((r) => ['approved', 'rejected', 'converted'].includes(r.status));
    return {
      ...base,
      pending_approval: (base.by_status.submitted || 0) + (base.by_status.under_review || 0),
      overdue_approvals: overdue,
      overdue_sla_hours: APPROVAL_SLA_HOURS,
      avg_approval_hours: averageApprovalHours(
        rows.map((r) => ({
          submitted_at: r.submitted_at as any,
          reviewed_at: r.reviewed_at as any,
        })),
      ),
      conversion_rate:
        base.count > 0
          ? round2(((base.by_status.converted || 0) / base.count) * 100)
          : 0,
      reviewed_count: reviewed.length,
    };
  }

  // ---------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------

  private async generatePrNumber(manager: any, orgId: string): Promise<string> {
    const today = new Date();
    const prefix = `PR-${today.toISOString().slice(0, 10).replace(/-/g, '')}-`;
    const last = await manager
      .createQueryBuilder(PurchaseRequisition, 'pr')
      .where('pr.organization_id = :org', { org: orgId })
      .andWhere('pr.pr_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('pr.pr_number', 'DESC')
      .getOne();
    let seq = 1;
    if (last) {
      const tail = last.pr_number.slice(prefix.length);
      const parsed = Number(tail);
      if (Number.isFinite(parsed)) seq = parsed + 1;
    }
    return buildPrNumber(today, seq);
  }
}
