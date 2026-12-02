import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import { InventoryItem } from '../inventory/entities';
import {
  ReturnAuthorization,
  ReturnInspection,
  ReturnItem,
  ReturnReason,
  ReturnShipment,
  ReturnsAnalytics,
  Disposition,
  RmaStatus,
} from './entities/returns.entity';
import {
  computeRecovery,
  generateRmaNumber,
  lineRecovery,
  slaState,
} from './returns-math.util';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const asDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const DEFAULT_REASONS: Array<{
  code: string;
  label: string;
  category: string;
  default_disposition: Disposition;
  restockable: boolean;
}> = [
  { code: 'DEFECT', label: 'Defective on arrival', category: 'quality', default_disposition: 'return_to_supplier', restockable: false },
  { code: 'DAMAGED', label: 'Damaged in transit', category: 'damage', default_disposition: 'return_to_supplier', restockable: false },
  { code: 'WRONG_ITEM', label: 'Wrong item delivered', category: 'fulfilment', default_disposition: 'return_to_supplier', restockable: true },
  { code: 'OVERAGE', label: 'Quantity overage', category: 'fulfilment', default_disposition: 'return_to_supplier', restockable: true },
  { code: 'NOT_NEEDED', label: 'No longer needed', category: 'cancellation', default_disposition: 'restock', restockable: true },
  { code: 'DUPLICATE', label: 'Duplicate shipment', category: 'fulfilment', default_disposition: 'restock', restockable: true },
  { code: 'QUALITY', label: 'Below quality standard', category: 'quality', default_disposition: 'return_to_supplier', restockable: false },
  { code: 'EXPIRED', label: 'Expired / near expiry', category: 'quality', default_disposition: 'scrap', restockable: false },
  { code: 'CUSTOMER', label: 'Customer return', category: 'customer', default_disposition: 'restock', restockable: true },
  { code: 'OTHER', label: 'Other', category: 'other', default_disposition: 'return_to_supplier', restockable: true },
];

@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    @InjectRepository(ReturnAuthorization)
    private readonly rmaRepo: Repository<ReturnAuthorization>,
    @InjectRepository(ReturnItem)
    private readonly itemRepo: Repository<ReturnItem>,
    @InjectRepository(ReturnInspection)
    private readonly inspectionRepo: Repository<ReturnInspection>,
    @InjectRepository(ReturnShipment)
    private readonly shipmentRepo: Repository<ReturnShipment>,
    @InjectRepository(ReturnReason)
    private readonly reasonRepo: Repository<ReturnReason>,
    @InjectRepository(ReturnsAnalytics)
    private readonly analyticsRepo: Repository<ReturnsAnalytics>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    private readonly audit: AuditService,
  ) {}

  private async auditEvent(
    orgId: string,
    userId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: userId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Audit write failed for ${action}: ${String(error)}`);
    }
  }

  private async getRma(orgId: string, id: string): Promise<ReturnAuthorization> {
    const rma = await this.rmaRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rma) throw new NotFoundException('RMA not found');
    return rma;
  }

  private async getItem(orgId: string, id: string): Promise<ReturnItem> {
    const item = await this.itemRepo.findOne({ where: { id, organization_id: orgId } });
    if (!item) throw new NotFoundException('Return item not found');
    return item;
  }

  // ==========================================================
  // REASON CATALOGUE
  // ==========================================================

  async ensureDefaultReasons(orgId: string): Promise<void> {
    const existing = await this.reasonRepo.count({ where: { organization_id: orgId } });
    if (existing > 0) return;
    for (const reason of DEFAULT_REASONS) {
      await this.reasonRepo.save(
        this.reasonRepo.create({ ...reason, organization_id: orgId } as unknown) as ReturnReason,
      );
    }
  }

  async listReasons(orgId: string, activeOnly = false) {
    await this.ensureDefaultReasons(orgId);
    return this.reasonRepo.find({
      where: activeOnly
        ? { organization_id: orgId, is_active: true }
        : { organization_id: orgId },
      order: { code: 'ASC' },
    });
  }

  async createReason(
    orgId: string,
    dto: {
      code: string;
      label: string;
      category?: string;
      default_disposition?: Disposition;
      restockable?: boolean;
    },
  ) {
    if (!dto?.code?.trim() || !dto?.label?.trim())
      throw new BadRequestException('code and label are required');
    const existing = await this.reasonRepo.findOne({
      where: { organization_id: orgId, code: dto.code.trim().toUpperCase() },
    });
    if (existing) throw new ConflictException('Reason code already exists');
    await this.ensureDefaultReasons(orgId);
    return this.reasonRepo.save(
      this.reasonRepo.create({
        organization_id: orgId,
        code: dto.code.trim().toUpperCase(),
        label: dto.label.trim(),
        category: dto.category || 'other',
        default_disposition: dto.default_disposition || 'return_to_supplier',
        restockable: dto.restockable !== false,
        is_active: true,
      } as unknown) as ReturnReason,
    );
  }

  async updateReason(orgId: string, id: string, dto: Partial<ReturnReason>) {
    const reason = await this.reasonRepo.findOne({ where: { id, organization_id: orgId } });
    if (!reason) throw new NotFoundException('Return reason not found');
    for (const key of ['label', 'category', 'default_disposition', 'restockable', 'is_active']) {
      if ((dto as any)[key] !== undefined) (reason as any)[key] = (dto as any)[key];
    }
    return this.reasonRepo.save(reason);
  }

  // ==========================================================
  // RMA LIFECYCLE
  // ==========================================================

  async createRma(
    orgId: string,
    userId: string,
    dto: {
      type?: 'supplier_return' | 'customer_return';
      reference_type?: string;
      reference_id?: string;
      supplier_id?: string;
      customer_name?: string;
      customer_email?: string;
      reason_code?: string;
      reason_id?: string;
      reason_details?: string;
      warehouse_id?: string;
      carrier?: string;
      tracking_number?: string;
      expected_at?: string;
      items: Array<{
        product_id?: string;
        sku?: string;
        description: string;
        qty_requested: number;
        unit_cost?: number;
      }>;
    },
  ) {
    await this.ensureDefaultReasons(orgId);
    if (!Array.isArray(dto?.items) || dto.items.length === 0)
      throw new BadRequestException('At least one return item is required');
    let reason: ReturnReason | null = null;
    if (dto.reason_id) {
      reason = await this.reasonRepo.findOne({
        where: { id: dto.reason_id, organization_id: orgId },
      });
    } else if (dto.reason_code) {
      reason = await this.reasonRepo.findOne({
        where: { organization_id: orgId, code: dto.reason_code.toUpperCase() },
      });
    }
    if (!reason)
      throw new BadRequestException('A valid reason_code or reason_id is required');

    const count = await this.rmaRepo.count({ where: { organization_id: orgId } });
    const expected = asDate(dto.expected_at) || new Date(Date.now() + 7 * 86_400_000);
    const rma = await this.rmaRepo.save(
      this.rmaRepo.create({
        organization_id: orgId,
        rma_number: generateRmaNumber(new Date(), count + 1),
        type: dto.type === 'customer_return' ? 'customer_return' : 'supplier_return',
        reference_type: (dto.reference_type || 'purchase_order') as any,
        reference_id: dto.reference_id || null,
        supplier_id: dto.supplier_id || null,
        customer_name: dto.customer_name || null,
        customer_email: dto.customer_email || null,
        reason_id: reason.id,
        reason_code: reason.code,
        reason_details: dto.reason_details || null,
        status: 'requested',
        requested_by: userId,
        warehouse_id: dto.warehouse_id || null,
        carrier: dto.carrier || null,
        tracking_number: dto.tracking_number || null,
        expected_at: expected,
        metadata: {},
      } as unknown) as ReturnAuthorization,
    );

    for (const line of dto.items) {
      const qty = Math.max(1, Math.floor(num(line.qty_requested)));
      await this.itemRepo.save(
        this.itemRepo.create({
          organization_id: orgId,
          rma_id: rma.id,
          product_id: line.product_id || null,
          sku: line.sku || null,
          description: line.description,
          qty_requested: qty,
          qty_received: 0,
          qty_accepted: 0,
          disposition: 'pending',
          unit_cost: round2(num(line.unit_cost)),
          line_recovery: 0,
        } as unknown) as ReturnItem,
      );
    }
    await this.auditEvent(orgId, userId, 'returns.rma.create', 'return_authorization', rma.id, {
      rma_number: rma.rma_number,
    });
    return this.getRmaById(orgId, rma.id);
  }

  async approveRma(orgId: string, userId: string, id: string, expectedAt?: string) {
    const rma = await this.getRma(orgId, id);
    if (rma.status !== 'requested')
      throw new ConflictException(`RMA is ${rma.status}, not requested`);
    rma.status = 'approved';
    rma.approved_by = userId;
    rma.approved_at = new Date();
    if (expectedAt) rma.expected_at = asDate(expectedAt) || rma.expected_at;
    const saved = await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.approve', 'return_authorization', saved.id);
    return saved;
  }

  async rejectRma(orgId: string, userId: string, id: string, reason?: string) {
    const rma = await this.getRma(orgId, id);
    if (rma.status !== 'requested')
      throw new ConflictException(`RMA is ${rma.status}, not requested`);
    rma.status = 'rejected';
    rma.approved_by = userId;
    rma.approved_at = new Date();
    rma.metadata = { ...(rma.metadata || {}), rejection_reason: reason || '' };
    const saved = await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.reject', 'return_authorization', saved.id);
    return saved;
  }

  async receiveRma(
    orgId: string,
    userId: string,
    id: string,
    dto: {
      items?: Array<{ item_id: string; qty_received: number }>;
      warehouse_id?: string;
      carrier?: string;
      tracking_number?: string;
    } = {},
  ) {
    const rma = await this.getRma(orgId, id);
    if (!['approved', 'requested'].includes(rma.status))
      throw new ConflictException(`RMA is ${rma.status}; cannot receive`);
    const lines = await this.itemRepo.find({ where: { organization_id: orgId, rma_id: id } });
    const overrides = new Map(
      (dto.items || []).map((i) => [i.item_id, Math.max(0, Math.floor(num(i.qty_received)))]),
    );
    for (const line of lines) {
      const qty = overrides.has(line.id) ? overrides.get(line.id)! : line.qty_requested;
      line.qty_received = qty;
      line.qty_accepted = qty;
      await this.itemRepo.save(line);
    }
    rma.status = 'received';
    rma.received_at = new Date();
    if (dto.warehouse_id) rma.warehouse_id = dto.warehouse_id;
    if (dto.carrier) rma.carrier = dto.carrier;
    if (dto.tracking_number) rma.tracking_number = dto.tracking_number;
    const saved = await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.receive', 'return_authorization', saved.id);
    return this.getRmaById(orgId, saved.id);
  }

  async inspectRma(
    orgId: string,
    userId: string,
    id: string,
    dto: { item_id?: string; findings?: string; passed: boolean; photos?: string[] },
  ) {
    const rma = await this.getRma(orgId, id);
    if (!['received', 'inspected'].includes(rma.status))
      throw new ConflictException(`RMA is ${rma.status}; inspection requires a received RMA`);
    if (dto.item_id) await this.getItem(orgId, dto.item_id);
    const inspection = await this.inspectionRepo.save(
      this.inspectionRepo.create({
        organization_id: orgId,
        rma_id: id,
        item_id: dto.item_id || null,
        inspector_id: userId,
        findings: dto.findings || null,
        passed: dto.passed === true,
        photos: Array.isArray(dto.photos) ? dto.photos : [],
        inspected_at: new Date(),
      } as unknown) as ReturnInspection,
    );
    const item = dto.item_id ? await this.getItem(orgId, dto.item_id) : null;
    if (item) {
      item.condition = dto.passed ? 'good' : 'damaged';
      await this.itemRepo.save(item);
    }
    rma.status = 'inspected';
    await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.inspect', 'return_inspection', inspection.id);
    return inspection;
  }

  async applyDisposition(
    orgId: string,
    userId: string,
    id: string,
    dto: {
      items: Array<{
        item_id: string;
        disposition: Disposition;
        qty_accepted?: number;
        condition?: string;
      }>;
    },
  ) {
    const rma = await this.getRma(orgId, id);
    if (!['received', 'inspected'].includes(rma.status))
      throw new ConflictException(`RMA is ${rma.status}; disposition not allowed`);
    if (!Array.isArray(dto?.items) || dto.items.length === 0)
      throw new BadRequestException('items array is required');
    const allowed: Disposition[] = [
      'restock',
      'return_to_supplier',
      'scrap',
      'repair',
      'liquidate',
    ];
    for (const entry of dto.items) {
      if (!allowed.includes(entry.disposition))
        throw new BadRequestException(`Invalid disposition ${entry.disposition}`);
      const item = await this.getItem(orgId, entry.item_id);
      if (item.rma_id !== id) throw new BadRequestException('Item does not belong to this RMA');
      if (entry.qty_accepted !== undefined)
        item.qty_accepted = Math.max(0, Math.floor(num(entry.qty_accepted)));
      if (entry.condition) item.condition = entry.condition as any;
      item.disposition = entry.disposition;
      item.line_recovery = lineRecovery(item as any);
      if (entry.disposition === 'restock' && item.sku) {
        const inventory = await this.inventoryRepo.findOne({
          where: rma.warehouse_id
            ? { sku: item.sku, warehouse_id: rma.warehouse_id }
            : { sku: item.sku },
        });
        if (inventory) {
          inventory.quantity_on_hand = num(inventory.quantity_on_hand) + item.qty_accepted;
          inventory.quantity_available = num(inventory.quantity_available) + item.qty_accepted;
          await this.inventoryRepo.save(inventory);
          item.restocked_at = new Date();
        }
      }
      await this.itemRepo.save(item);
    }
    rma.status = 'inspected';
    await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.disposition', 'return_authorization', id, {
      items: dto.items.length,
    });
    return this.getRmaById(orgId, id);
  }

  async completeRma(
    orgId: string,
    userId: string,
    id: string,
    dto: { credit_memo_reference?: string } = {},
  ) {
    const rma = await this.getRma(orgId, id);
    if (!['received', 'inspected'].includes(rma.status))
      throw new ConflictException(`RMA is ${rma.status}; cannot complete`);
    const items = await this.itemRepo.find({ where: { organization_id: orgId, rma_id: id } });
    const summary = computeRecovery(items as any);
    rma.recovered_amount = summary.recovered_value;
    rma.refund_amount = round2(summary.gross_value - summary.recovered_value);
    rma.credit_memo_reference = dto.credit_memo_reference || null;
    rma.status = 'completed';
    rma.completed_at = new Date();
    const saved = await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.complete', 'return_authorization', saved.id, {
      refund_amount: saved.refund_amount,
      recovered_amount: saved.recovered_amount,
    });
    return saved;
  }

  async cancelRma(orgId: string, userId: string, id: string, reason?: string) {
    const rma = await this.getRma(orgId, id);
    if (['completed', 'cancelled'].includes(rma.status))
      throw new ConflictException(`RMA is already ${rma.status}`);
    rma.status = 'cancelled';
    rma.metadata = { ...(rma.metadata || {}), cancellation_reason: reason || '' };
    const saved = await this.rmaRepo.save(rma);
    await this.auditEvent(orgId, userId, 'returns.rma.cancel', 'return_authorization', saved.id);
    return saved;
  }

  // ==========================================================
  // QUERIES
  // ==========================================================

  async listRmas(
    orgId: string,
    filters: {
      status?: RmaStatus;
      type?: string;
      supplier_id?: string;
      reason_code?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.rmaRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('r.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('r.type = :type', { type: filters.type });
    if (filters.supplier_id)
      qb.andWhere('r.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.reason_code)
      qb.andWhere('r.reason_code = :reason_code', { reason_code: filters.reason_code });
    if (filters.from) qb.andWhere('r.created_at >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('r.created_at <= :to', { to: new Date(filters.to) });
    qb.orderBy('r.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((r) => ({
        ...r,
        sla_state: slaState(r.expected_at, r.received_at),
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async getRmaById(orgId: string, id: string) {
    const rma = await this.getRma(orgId, id);
    const [items, inspections, shipments] = await Promise.all([
      this.itemRepo.find({ where: { organization_id: orgId, rma_id: id } }),
      this.inspectionRepo.find({ where: { organization_id: orgId, rma_id: id } }),
      this.shipmentRepo.find({ where: { organization_id: orgId, rma_id: id } }),
    ]);
    return {
      ...rma,
      sla_state: slaState(rma.expected_at, rma.received_at),
      items,
      inspections,
      shipments,
    };
  }

  // ==========================================================
  // SHIPMENTS
  // ==========================================================

  async addShipment(
    orgId: string,
    userId: string,
    rmaId: string,
    dto: {
      direction?: 'outbound' | 'inbound';
      carrier?: string;
      tracking_number?: string;
      label_url?: string;
      cost?: number;
    },
  ) {
    await this.getRma(orgId, rmaId);
    const shipment = await this.shipmentRepo.save(
      this.shipmentRepo.create({
        organization_id: orgId,
        rma_id: rmaId,
        direction: dto.direction === 'outbound' ? 'outbound' : 'inbound',
        carrier: dto.carrier || null,
        tracking_number: dto.tracking_number || null,
        label_url: dto.label_url || null,
        cost: round2(num(dto.cost)),
        shipped_at: new Date(),
      } as unknown) as ReturnShipment,
    );
    await this.auditEvent(orgId, userId, 'returns.shipment.add', 'return_shipment', shipment.id);
    return shipment;
  }

  async listShipments(orgId: string, rmaId?: string) {
    return this.shipmentRepo.find({
      where: rmaId
        ? { organization_id: orgId, rma_id: rmaId }
        : { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  // ==========================================================
  // ANALYTICS
  // ==========================================================

  async overview(orgId: string) {
    const all = await this.rmaRepo.find({ where: { organization_id: orgId } });
    const statusCounts: Record<string, number> = {};
    for (const rma of all) statusCounts[rma.status] = (statusCounts[rma.status] || 0) + 1;
    const completed = all.filter((r) => r.status === 'completed');
    const overdue = all.filter(
      (r) => slaState(r.expected_at, r.received_at) === 'overdue',
    );
    const recovered = completed.reduce((s, r) => s + num(r.recovered_amount), 0);
    const refunded = completed.reduce((s, r) => s + num(r.refund_amount), 0);
    const gross = recovered + refunded;
    const byReason: Record<string, number> = {};
    for (const rma of all) {
      const key = rma.reason_code || 'UNKNOWN';
      byReason[key] = (byReason[key] || 0) + 1;
    }
    const topReason = Object.entries(byReason).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return {
      total_rmas: all.length,
      status_counts: statusCounts,
      open_rmas: all.filter((r) =>
        ['requested', 'approved', 'received', 'inspected'].includes(r.status),
      ).length,
      completed_rmas: completed.length,
      overdue_rmas: overdue.length,
      refund_amount: round2(refunded),
      recovered_amount: round2(recovered),
      recovery_rate_pct: gross > 0 ? round2((recovered / gross) * 100) : 0,
      top_reason: topReason,
      generated_at: new Date().toISOString(),
    };
  }

  async byReason(orgId: string) {
    const all = await this.rmaRepo.find({ where: { organization_id: orgId } });
    const map = new Map<string, { count: number; recovered: number; refunded: number }>();
    for (const r of all) {
      const key = r.reason_code || 'UNKNOWN';
      const entry = map.get(key) || { count: 0, recovered: 0, refunded: 0 };
      entry.count += 1;
      entry.recovered += num(r.recovered_amount);
      entry.refunded += num(r.refund_amount);
      map.set(key, entry);
    }
    return Array.from(map.entries()).map(([reason_code, v]) => ({
      reason_code,
      count: v.count,
      recovered_amount: round2(v.recovered),
      refund_amount: round2(v.refunded),
    }));
  }

  async bySupplier(orgId: string) {
    const all = await this.rmaRepo.find({ where: { organization_id: orgId } });
    const map = new Map<string, { count: number; completed: number; refunded: number }>();
    for (const r of all) {
      const key = r.supplier_id || 'unassigned';
      const entry = map.get(key) || { count: 0, completed: 0, refunded: 0 };
      entry.count += 1;
      if (r.status === 'completed') entry.completed += 1;
      entry.refunded += num(r.refund_amount);
      map.set(key, entry);
    }
    return Array.from(map.entries()).map(([supplier_id, v]) => ({
      supplier_id,
      rma_count: v.count,
      completed_count: v.completed,
      refund_amount: round2(v.refunded),
    }));
  }

  // ==========================================================
  // SCHEDULED MAINTENANCE
  // ==========================================================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async snapshotAnalytics(): Promise<void> {
    try {
      const organizations = await this.rmaRepo
        .createQueryBuilder('r')
        .select('DISTINCT r.organization_id', 'organization_id')
        .getRawMany<{ organization_id: string }>();
      const yesterday = isoDate(new Date(Date.now() - 86_400_000));
      for (const { organization_id: orgId } of organizations) {
        const overview = await this.overview(orgId);
        const snapshot = await this.analyticsRepo.findOne({
          where: { organization_id: orgId, snapshot_date: yesterday },
        });
        const entity = snapshot ||
          this.analyticsRepo.create({
            organization_id: orgId,
            snapshot_date: yesterday,
          } as unknown) as ReturnsAnalytics;
        Object.assign(entity, {
          rmas_opened: overview.open_rmas,
          rmas_completed: overview.completed_rmas,
          rmas_overdue: overview.overdue_rmas,
          refund_amount: overview.refund_amount,
          recovered_amount: overview.recovered_amount,
          recovery_rate_pct: overview.recovery_rate_pct,
          top_reason: overview.top_reason,
        });
        await this.analyticsRepo.save(entity);
      }
    } catch (error) {
      this.logger.error(`Returns analytics cron failed: ${String(error)}`);
    }
  }
}
