import { ReceiptLotAllocation } from './entities/receipt-lot-allocation.entity';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In, IsNull } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
  OPEN_INBOUND_STATUSES,
} from './entities/inbound.entity';
import {
  ACTIVE_RETURN_STATUSES,
  InboundReturn,
  InboundReturnEvent,
  InboundReturnRecovery,
  OPEN_RETURN_STATUSES,
} from './entities/inbound-return.entity';
import {
  AcknowledgeReturnDto,
  CancelReturnDto,
  CloseReturnDto,
  CreateReturnCreditNoteDto,
  CreateReturnDto,
  DispatchReturnDto,
  ReturnQueryDto,
  RecoverReturnDto,
  UpdateReturnDto,
} from './dto';
import {
  InventoryItem,
  InventoryLot,
  InventoryMovement,
} from '../inventory/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { Invoice } from '../payment/entities';
import { PaymentService } from '../payment/payment.service';
import { OperationsService } from '../operations/operations.service';
import {
  MAX_STOCK_QUANTITY,
  stockQuantity,
  stockUnits,
} from '../utils/quantity.util';
import { csvFilename, serializeCsv } from '../utils/csv.util';
import { invoiceCents } from '../payment/invoice-money';
import { isUniqueViolation } from '../utils/db-error.util';

interface Actor {
  id: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
  role: string;
}

const EXPORT_LIMIT = 10_000;

@Injectable()
export class InboundReturnsService {
  constructor(
    private readonly db: DataSource,
    private readonly operations: OperationsService,
    private readonly payments: PaymentService,
  ) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new BadRequestException('Workspace required');
    }
    return actor.organization_id;
  }

  private actorName(actor: Actor): string {
    return (
      `${actor.first_name || ''} ${actor.last_name || ''}`
        .trim()
        .slice(0, 200) || 'Workspace member'
    );
  }

  private async getReturn(
    actor: Actor,
    id: string,
    manager = this.db.manager,
    lock = false,
  ): Promise<InboundReturn> {
    const query = manager
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .where('ret.id = :id AND ret.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (lock && this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    const record = await query.getOne();
    if (!record) throw new NotFoundException('Supplier return not found');
    return record;
  }

  private async lockPlan(
    actor: Actor,
    id: string,
    manager: EntityManager,
  ): Promise<InboundPlan> {
    const query = manager
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where('plan.id = :id AND plan.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    const plan = await query.getOne();
    if (!plan) throw new NotFoundException('Incoming stock plan not found');
    return plan;
  }

  private async lockReceipt(
    actor: Actor,
    id: string,
    manager: EntityManager,
  ): Promise<InboundReceipt> {
    const query = manager
      .getRepository(InboundReceipt)
      .createQueryBuilder('receipt')
      .where('receipt.id = :id AND receipt.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    const receipt = await query.getOne();
    if (!receipt) throw new NotFoundException('Inbound receipt not found');
    return receipt;
  }

  private async lockItem(
    actor: Actor,
    id: string,
    warehouseId: string,
    manager: EntityManager,
  ): Promise<InventoryItem> {
    const ownership = await manager
      .getRepository(InventoryItem)
      .findOne({ where: { id }, relations: ['warehouse'] });
    if (
      !ownership?.warehouse ||
      ownership.warehouse.organization_id !== this.org(actor) ||
      ownership.warehouse_id !== warehouseId
    ) {
      throw new NotFoundException('Inventory item not found');
    }
    const query = manager
      .getRepository(InventoryItem)
      .createQueryBuilder('item')
      .where('item.id = :id', { id });
    if (this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    const item = await query.getOne();
    if (!item) throw new NotFoundException('Inventory item not found');
    return item;
  }

  private async lockLot(
    id: string,
    itemId: string,
    manager: EntityManager,
  ): Promise<InventoryLot | null> {
    const query = manager
      .getRepository(InventoryLot)
      .createQueryBuilder('lot')
      .where('lot.id = :id AND lot.item_id = :itemId', { id, itemId });
    if (this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    return query.getOne();
  }

  private async lockPo(
    actor: Actor,
    id: string,
    manager: EntityManager,
  ): Promise<PurchaseOrder> {
    const query = manager
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.id = :id AND po.organization_id = :org', {
        id,
        org: this.org(actor),
      });
    if (this.db.options.type === 'postgres') {
      query.setLock('pessimistic_write');
    }
    const po = await query.getOne();
    if (!po) throw new NotFoundException('Purchase order not found');
    return po;
  }

  private assertVersion(record: InboundReturn, version: number): void {
    if (record.version !== version) {
      throw new ConflictException(
        'This return record changed. Refresh it before saving.',
      );
    }
  }

  private async addEvent(
    manager: EntityManager,
    actor: Actor,
    returnId: string,
    kind: string,
    message: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await manager.getRepository(InboundReturnEvent).save({
      organization_id: this.org(actor),
      return_id: returnId,
      actor_id: actor.id,
      actor_name: this.actorName(actor),
      kind,
      message,
      metadata: metadata || null,
    });
  }

  private async addPlanEvent(
    manager: EntityManager,
    actor: Actor,
    planId: string,
    kind: string,
    message: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await manager.getRepository(InboundEvent).save({
      organization_id: this.org(actor),
      plan_id: planId,
      actor_id: actor.id,
      actor_name: this.actorName(actor),
      kind,
      message,
      metadata: metadata || null,
    });
  }

  private async updateReturn(
    manager: EntityManager,
    record: InboundReturn,
    fields: Partial<InboundReturn>,
  ): Promise<void> {
    const result = await manager.getRepository(InboundReturn).update(
      {
        id: record.id,
        organization_id: record.organization_id,
        version: record.version,
      },
      { ...fields, version: record.version + 1 },
    );
    if (result.affected !== 1) {
      throw new ConflictException(
        'This return record changed concurrently. No changes were applied.',
      );
    }
  }

  private async updateItemBalances(
    manager: EntityManager,
    item: InventoryItem,
    onHandDeltaUnits: number,
    onOrderDeltaUnits: number,
  ): Promise<void> {
    const nextOnHand = stockUnits(item.quantity_on_hand) + onHandDeltaUnits;
    const nextOnOrder = stockUnits(item.quantity_on_order) + onOrderDeltaUnits;
    const reserved = stockUnits(item.quantity_reserved);
    const nextAvailable = nextOnHand - reserved;
    if (
      ![nextOnHand, nextOnOrder, nextAvailable].every(Number.isSafeInteger)
    ) {
      throw new BadRequestException(
        'Stock quantities must be finite supported values',
      );
    }
    if (nextOnHand < 0) {
      throw new ConflictException(
        'Insufficient on-hand stock to complete this return',
      );
    }
    if (nextAvailable < 0) {
      throw new ConflictException(
        `Cannot return stock reserved for active commitments (${stockQuantity(reserved)} reserved, ${stockQuantity(stockUnits(item.quantity_available))} available)`,
      );
    }
    if (nextOnOrder < 0) {
      throw new ConflictException(
        'Recorded incoming balance is below the commitment adjustment required',
      );
    }
    if (
      nextOnHand > stockUnits(MAX_STOCK_QUANTITY) ||
      nextOnOrder > stockUnits(MAX_STOCK_QUANTITY)
    ) {
      throw new BadRequestException(
        'Inventory quantity exceeds supported capacity',
      );
    }
    const status =
      nextOnHand <= 0
        ? 'out_of_stock'
        : nextAvailable <= stockUnits(item.reorder_point)
          ? 'low_stock'
          : 'in_stock';
    const result = await manager.getRepository(InventoryItem).update(
      { id: item.id, warehouse_id: item.warehouse_id, version: item.version },
      {
        quantity_on_hand: stockQuantity(nextOnHand),
        quantity_available: stockQuantity(nextAvailable),
        quantity_on_order: stockQuantity(nextOnOrder),
        status,
        version: item.version + 1,
      },
    );
    if (result.affected !== 1) {
      throw new ConflictException(
        'Inventory changed concurrently. Refresh before retrying.',
      );
    }
  }

  private makeReturnNumber(orgId: string): string {
    const year = new Date().getUTCFullYear();
    const orgTag = orgId.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase();
    const suffix = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
    return `RMA-${year}-${orgTag}-${suffix}`;
  }

  private decorate(record: InboundReturn) {
    const today = new Date().toISOString().slice(0, 10);
    return {
      ...record,
      overdue:
        (OPEN_RETURN_STATUSES as readonly string[]).includes(record.status) &&
        Boolean(record.expected_resolution_date) &&
        record.expected_resolution_date < today,
    };
  }

  async create(actor: Actor, dto: CreateReturnDto) {
    const qtyUnits = stockUnits(dto.returned_quantity);
    if (!Number.isSafeInteger(qtyUnits) || qtyUnits <= 0) {
      throw new BadRequestException(
        'Returned quantity must be a positive supported value',
      );
    }
    const returnType = dto.return_type || 'supplier_return';
    const reopenCommitment = Boolean(dto.reopen_commitment);
    const creditStatus =
      returnType === 'receipt_reversal'
        ? 'none'
        : dto.expect_credit
          ? 'pending_claim'
          : 'none';
    const creditAmount =
      dto.credit_amount !== undefined && dto.credit_amount !== null
        ? (() => {
            const c = invoiceCents(dto.credit_amount);
            if (c === undefined || c <= 0n) {
              throw new BadRequestException(
                'Credit amount must be a positive value with at most two decimal places',
              );
            }
            return Number(c) / 100;
          })()
        : null;
    const creditCurrency = creditAmount
      ? (dto.credit_currency || 'INR').toUpperCase()
      : null;

    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          receipt_id: dto.receipt_id,
          returned_quantity: qtyUnits,
          return_type: returnType,
          reopen_commitment: reopenCommitment,
          reason_category: dto.reason_category,
          reason_notes: dto.reason_notes.trim(),
          expected_resolution_date: dto.expected_resolution_date || null,
          credit_amount: creditAmount,
          credit_currency: creditCurrency,
          expect_credit: Boolean(dto.expect_credit),
        }),
      )
      .digest('hex');

    let saved: InboundReturn;
    let replayed = false;

    try {
      await this.db.transaction(async (manager) => {
        const existing = await manager.getRepository(InboundReturn).findOne({
          where: {
            organization_id: this.org(actor),
            client_request_id: dto.client_request_id,
          },
        });
        if (existing) {
          if (
            existing.receipt_id !== dto.receipt_id ||
            existing.request_fingerprint !== fingerprint
          ) {
            throw new ConflictException(
              'Request id was already used for a different return or reversal',
            );
          }
          saved = existing;
          replayed = true;
          return;
        }

        const receipt = await this.lockReceipt(actor, dto.receipt_id, manager);
        if (stockUnits(receipt.accepted_quantity) <= 0) {
          throw new BadRequestException(
            'This receipt has no accepted stock to return or reverse',
          );
        }
        const plan = await this.lockPlan(actor, receipt.plan_id, manager);

        const priorRow = await manager
          .getRepository(InboundReturn)
          .createQueryBuilder('ret')
          .select('COALESCE(SUM(ret.returned_quantity - ret.recovered_quantity), 0)', 'returned')
          .where(
            'ret.organization_id = :org AND ret.receipt_id = :receipt AND ret.status IN (:...statuses)',
            {
              org: this.org(actor),
              receipt: receipt.id,
              statuses: ACTIVE_RETURN_STATUSES,
            },
          )
          .getRawOne();
        const priorReturnedUnits = stockUnits(priorRow?.returned || 0);
        const returnableUnits =
          stockUnits(receipt.accepted_quantity) - priorReturnedUnits;
        if (qtyUnits > returnableUnits) {
          throw new ConflictException(
            `Only ${stockQuantity(Math.max(0, returnableUnits))} accepted units remain returnable on this receipt`,
          );
        }

        if (plan.order_line_id && !Number.isInteger(dto.returned_quantity)) {
          throw new BadRequestException(
            'PO-linked returns must use whole units matching the purchase order line',
          );
        }
        if (reopenCommitment) {
          if (plan.status === 'cancelled') {
            throw new ConflictException(
              'Cannot reopen incoming commitment on a cancelled plan. Record a non-reopening return instead.',
            );
          }
          if (qtyUnits > stockUnits(plan.accepted_quantity)) {
            throw new ConflictException(
              'Cannot reopen more commitment than the plan currently records as accepted',
            );
          }
        }

        let po: PurchaseOrder | null = null;
        let line: OrderItem | null = null;
        if (plan.purchase_order_id) {
          po = await this.lockPo(actor, plan.purchase_order_id, manager);
          if (['cancelled', 'rejected'].includes(po.status)) {
            throw new ConflictException(
              `Purchase order '${po.status}' cannot accept returns or reversals`,
            );
          }
          if (reopenCommitment && po.status === 'closed') {
            throw new ConflictException(
              'Cannot reopen an incoming commitment on a closed purchase order. Use a permanent supplier return without reopening.',
            );
          }
          if (plan.order_line_id) {
            line = await manager.getRepository(OrderItem).findOne({
              where: { id: plan.order_line_id, purchase_order_id: po.id },
            });
            if (!line) {
              throw new NotFoundException('Linked purchase order line not found');
            }
            if (stockUnits(line.received_quantity || 0) < qtyUnits) {
              throw new ConflictException(
                'Purchase order line received quantity is lower than this return amount',
              );
            }
          }
        }

        const item = await this.lockItem(
          actor,
          plan.item_id,
          plan.warehouse_id,
          manager,
        );

        const allocation = await manager.getRepository(ReceiptLotAllocation).findOne({
          where: { organization_id: this.org(actor), receipt_id: receipt.id, revoked_at: IsNull() },
        });
        const effectiveLotId = receipt.lot_id || allocation?.lot_id;
        let lot: InventoryLot | null = null;
        if (effectiveLotId) {
          lot = await this.lockLot(effectiveLotId, item.id, manager);
          if (!lot) {
            throw new ConflictException(
              'The inventory lot created by this receipt no longer exists; reconcile it manually before returning',
            );
          }
          const remainingLotUnits = stockUnits(lot.quantity) - qtyUnits;
          if (remainingLotUnits < 0) {
            throw new ConflictException(
              `Receipt lot ${lot.lot_number} has only ${stockQuantity(lot.quantity)} units left`,
            );
          }
          await manager.getRepository(InventoryLot).update(lot.id, {
            quantity: stockQuantity(remainingLotUnits),
          });
        }

        // Trigger-safe ordering: when reopening a commitment, raise inventory
        // `quantity_on_order` BEFORE lowering `plan.accepted_quantity` so
        // TRG_inbound_inventory_balance always sees on_order >= open commitment.
        await this.updateItemBalances(
          manager,
          item,
          -qtyUnits,
          reopenCommitment ? qtyUnits : 0,
        );

        if (reopenCommitment) {
          const nextAccepted = stockUnits(plan.accepted_quantity) - qtyUnits;
          const nextStatus = nextAccepted > 0 ? 'partial' : 'expected';
          const planUpdate = await manager.getRepository(InboundPlan).update(
            {
              id: plan.id,
              organization_id: this.org(actor),
              version: plan.version,
            },
            {
              accepted_quantity: stockQuantity(nextAccepted),
              status: nextStatus,
              completed_at: null,
              version: plan.version + 1,
            },
          );
          if (planUpdate.affected !== 1) {
            throw new ConflictException(
              'Incoming plan changed concurrently. Refresh before retrying.',
            );
          }
        }

        if (line && po) {
          const nextLineReceived =
            stockUnits(line.received_quantity || 0) - qtyUnits;
          const lineQty = Number(stockQuantity(nextLineReceived));
          await manager.getRepository(OrderItem).update(line.id, {
            received_quantity: lineQty,
            status:
              lineQty >= Number(line.quantity)
                ? 'received'
                : lineQty > 0
                  ? 'partially_received'
                  : 'pending',
          });
          if (reopenCommitment && po.status === 'received') {
            await manager.getRepository(PurchaseOrder).update(po.id, {
              status: 'acknowledged',
            });
          }
        }

        const returnNumber = this.makeReturnNumber(this.org(actor));
        const movement = await manager.getRepository(InventoryMovement).save({
          item_id: item.id,
          warehouse_id: item.warehouse_id,
          movement_type: 'return',
          quantity: dto.returned_quantity,
          reference: returnNumber,
          reference_type:
            returnType === 'receipt_reversal'
              ? 'inbound_receipt_reversal'
              : 'inbound_return',
          notes: `${dto.reason_category}: ${dto.reason_notes.trim()}`.slice(
            0,
            2000,
          ),
          performed_by: actor.id,
          status: 'completed',
        });

        const repo = manager.getRepository(InboundReturn);
        saved = await repo.save(
          repo.create({
            organization_id: this.org(actor),
            return_number: returnNumber,
            plan_id: plan.id,
            receipt_id: receipt.id,
            purchase_order_id: plan.purchase_order_id || null,
            order_line_id: plan.order_line_id || null,
            po_number: plan.po_number || null,
            warehouse_id: plan.warehouse_id,
            warehouse_name: plan.warehouse_name,
            item_id: plan.item_id,
            sku: plan.sku,
            item_name: plan.item_name,
            unit: plan.unit,
            supplier_name: plan.supplier_name || '',
            client_request_id: dto.client_request_id,
            request_fingerprint: fingerprint,
            return_type: returnType,
            returned_quantity: dto.returned_quantity,
            reopen_commitment: reopenCommitment,
            reason_category: dto.reason_category,
            reason_notes: dto.reason_notes.trim(),
            status: 'requested',
            expected_resolution_date: dto.expected_resolution_date || null,
            credit_status: creditStatus,
            credit_amount: creditAmount,
            credit_currency: creditCurrency,
            movement_id: movement.id,
            lot_id: lot?.id || null,
            stock_reversed: true,
            requested_by: actor.id,
            requester_name: this.actorName(actor),
          }),
        );

        await this.addEvent(
          manager,
          actor,
          saved.id,
          'created',
          `${returnType === 'receipt_reversal' ? 'Receipt reversal' : 'Supplier return'} ${returnNumber} recorded for ${dto.returned_quantity} ${plan.unit || 'units'}. Owned stock decremented atomically${reopenCommitment ? ' and incoming commitment reopened' : ''}.`,
          {
            receipt_id: receipt.id,
            returned_quantity: dto.returned_quantity,
            movement_id: movement.id,
            lot_id: lot?.id || null,
            reopen_commitment: reopenCommitment,
            reason_category: dto.reason_category,
          },
        );
        await this.addPlanEvent(
          manager,
          actor,
          plan.id,
          'returned',
          `${returnNumber}: ${dto.returned_quantity} ${plan.unit || 'units'} reversed from receipt (${dto.reason_category})${reopenCommitment ? '; incoming commitment reopened for replacement' : ''}`,
          {
            return_id: saved.id,
            return_number: returnNumber,
            receipt_id: receipt.id,
            returned_quantity: dto.returned_quantity,
            reopen_commitment: reopenCommitment,
          },
        );
        await manager.getRepository(AuditLog).save({
          organization_id: this.org(actor),
          actor_user_id: actor.id,
          action:
            returnType === 'receipt_reversal'
              ? 'inbound.receipt_reversed'
              : 'inbound.return_created',
          resource_type: 'inbound_return',
          resource_id: saved.id,
          metadata: {
            return_number: returnNumber,
            plan_id: plan.id,
            receipt_id: receipt.id,
            po_id: plan.purchase_order_id,
            quantity: dto.returned_quantity,
            reopen_commitment: reopenCommitment,
          },
        });
      });
    } catch (error: any) {
      if (
        isUniqueViolation(error) ||
        String(error?.message).includes('UQ_inbound_rma_return_request')
      ) {
        throw new ConflictException(
          'Return request id or number already used. Reload before retrying.',
        );
      }
      throw error;
    }

    return {
      return_record: this.decorate(saved!),
      idempotent_replay: replayed,
    };
  }

  private buildListQuery(actor: Actor, q: ReturnQueryDto) {
    const query = this.db
      .getRepository(InboundReturn)
      .createQueryBuilder('ret')
      .where('ret.organization_id = :org', { org: this.org(actor) });
    if (q.status) query.andWhere('ret.status = :status', { status: q.status });
    if (q.credit_status) {
      query.andWhere('ret.credit_status = :creditStatus', {
        creditStatus: q.credit_status,
      });
    }
    if (q.return_type) {
      query.andWhere('ret.return_type = :returnType', {
        returnType: q.return_type,
      });
    }
    if (q.reason_category) {
      query.andWhere('ret.reason_category = :reasonCategory', {
        reasonCategory: q.reason_category,
      });
    }
    if (q.warehouse_id) {
      query.andWhere('ret.warehouse_id = :warehouse', {
        warehouse: q.warehouse_id,
      });
    }
    if (q.plan_id) {
      query.andWhere('ret.plan_id = :planId', { planId: q.plan_id });
    }
    if (q.receipt_id) {
      query.andWhere('ret.receipt_id = :receiptId', {
        receiptId: q.receipt_id,
      });
    }
    if (q.overdue === 'true') {
      query.andWhere(
        'ret.status IN (:...open) AND ret.expected_resolution_date < :today',
        {
          open: OPEN_RETURN_STATUSES,
          today: new Date().toISOString().slice(0, 10),
        },
      );
    }
    if (q.q?.trim()) {
      query.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(ret.return_number) LIKE :search')
            .orWhere('LOWER(ret.sku) LIKE :search')
            .orWhere('LOWER(ret.supplier_name) LIKE :search')
            .orWhere('LOWER(ret.po_number) LIKE :search')
            .orWhere('LOWER(ret.supplier_rma_reference) LIKE :search'),
        ),
        { search: `%${q.q.trim().toLowerCase()}%` },
      );
    }
    return query;
  }

  async list(actor: Actor, q: ReturnQueryDto) {
    const [items, total] = await this.buildListQuery(actor, q)
      .orderBy('ret.created_at', 'DESC')
      .addOrderBy('ret.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return {
      items: items.map((item) => this.decorate(item)),
      total,
      page: q.page,
      pages: Math.ceil(total / q.limit),
    };
  }

  async summary(actor: Actor) {
    const org = this.org(actor);
    const today = new Date().toISOString().slice(0, 10);
    const [statuses, creditCounts, overdue, pendingClaims] = await Promise.all([
      this.db
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .select('ret.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('ret.organization_id = :org', { org })
        .groupBy('ret.status')
        .getRawMany(),
      this.db
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .select('ret.credit_currency', 'currency')
        .addSelect('SUM(ret.credit_amount)', 'total')
        .where(
          'ret.organization_id = :org AND ret.credit_status = :pending AND ret.credit_amount IS NOT NULL AND ret.status <> :cancelled',
          { org, pending: 'pending_claim', cancelled: 'cancelled' },
        )
        .groupBy('ret.credit_currency')
        .getRawMany(),
      this.db
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .where(
          'ret.organization_id = :org AND ret.status IN (:...open) AND ret.expected_resolution_date < :today',
          { org, open: OPEN_RETURN_STATUSES, today },
        )
        .getCount(),
      this.db
        .getRepository(InboundReturn)
        .createQueryBuilder('ret')
        .where(
          'ret.organization_id = :org AND ret.credit_status = :pending AND ret.status <> :cancelled',
          { org, pending: 'pending_claim', cancelled: 'cancelled' },
        )
        .getCount(),
    ]);

    return {
      statuses: Object.fromEntries(
        statuses.map((row) => [row.status, Number(row.count)]),
      ),
      overdue,
      pending_credit_claims: pendingClaims,
      pending_credit_by_currency: creditCounts.map((row) => ({
        currency: row.currency || 'INR',
        total: Number(row.total || 0),
      })),
    };
  }

  async detail(actor: Actor, id: string) {
    const record = await this.getReturn(actor, id);
    return this.decorate(record);
  }

  async listForPlan(actor: Actor, planId: string) {
    const plan = await this.db.getRepository(InboundPlan).findOne({
      where: { id: planId, organization_id: this.org(actor) },
      select: ['id'],
    });
    if (!plan) throw new NotFoundException('Incoming stock plan not found');
    const items = await this.db.getRepository(InboundReturn).find({
      where: { organization_id: this.org(actor), plan_id: plan.id },
      order: { created_at: 'DESC', id: 'DESC' },
    });
    return items.map((item) => this.decorate(item));
  }

  async update(actor: Actor, id: string, dto: UpdateReturnDto) {
    await this.db.transaction(async (manager) => {
      const record = await this.getReturn(actor, id, manager, true);
      this.assertVersion(record, dto.version);
      if (['closed', 'cancelled', 'recovered'].includes(record.status)) {
        throw new ConflictException(
          'Closed or cancelled return records are immutable',
        );
      }
      const fields: Partial<InboundReturn> = {};
      for (const key of [
        'carrier',
        'tracking_reference',
        'supplier_rma_reference',
        'expected_resolution_date',
        'reason_notes',
      ] as const) {
        if (dto[key] !== undefined) fields[key] = dto[key];
      }
      if (!Object.keys(fields).length) return;
      await this.updateReturn(manager, record, fields);
      await this.addEvent(
        manager,
        actor,
        record.id,
        'updated',
        `Updated ${Object.keys(fields).join(', ')}`,
        fields,
      );
    });
    return this.detail(actor, id);
  }

  async dispatch(actor: Actor, id: string, dto: DispatchReturnDto) {
    await this.db.transaction(async (manager) => {
      const record = await this.getReturn(actor, id, manager, true);
      this.assertVersion(record, dto.version);
      if (record.status !== 'requested') {
        throw new ConflictException(
          `Only requested returns can be dispatched (current status: ${record.status})`,
        );
      }
      const fields: Partial<InboundReturn> = {
        status: 'dispatched',
        dispatched_at: new Date(),
        ...(dto.carrier !== undefined ? { carrier: dto.carrier } : {}),
        ...(dto.tracking_reference !== undefined
          ? { tracking_reference: dto.tracking_reference }
          : {}),
        ...(dto.supplier_rma_reference !== undefined
          ? { supplier_rma_reference: dto.supplier_rma_reference }
          : {}),
      };
      await this.updateReturn(manager, record, fields);
      await this.addEvent(
        manager,
        actor,
        record.id,
        'dispatched',
        `Return shipment dispatched${dto.carrier ? ` via ${dto.carrier}` : ''}${dto.tracking_reference ? ` (${dto.tracking_reference})` : ''}`,
        fields,
      );
    });
    return this.detail(actor, id);
  }

  async acknowledge(actor: Actor, id: string, dto: AcknowledgeReturnDto) {
    await this.db.transaction(async (manager) => {
      const record = await this.getReturn(actor, id, manager, true);
      this.assertVersion(record, dto.version);
      if (!['requested', 'dispatched'].includes(record.status)) {
        throw new ConflictException(
          `Cannot acknowledge a return in status '${record.status}'`,
        );
      }
      const fields: Partial<InboundReturn> = {
        status: 'acknowledged',
        acknowledged_at: new Date(),
        ...(dto.supplier_rma_reference !== undefined
          ? { supplier_rma_reference: dto.supplier_rma_reference }
          : {}),
      };
      await this.updateReturn(manager, record, fields);
      await this.addEvent(
        manager,
        actor,
        record.id,
        'acknowledged',
        `Supplier acknowledged return${dto.supplier_rma_reference ? ` (RMA: ${dto.supplier_rma_reference})` : ''}${dto.notes ? `. ${dto.notes}` : ''}`,
        { supplier_rma_reference: dto.supplier_rma_reference || null },
      );
    });
    return this.detail(actor, id);
  }

  async linkOrCreateCreditNote(
    actor: Actor,
    id: string,
    dto: CreateReturnCreditNoteDto,
  ) {
    let creditInvoice!: Invoice;
    try {
      await this.db.transaction(async (manager) => {
        const current = await this.getReturn(actor, id, manager, true);
        this.assertVersion(current, dto.version);
        if (
          ['cancelled', 'recovered'].includes(current.status) ||
          current.return_type === 'receipt_reversal'
        ) {
          throw new ConflictException(
            'Cancelled returns and receipt reversals cannot claim credit',
          );
        }
        if (current.credit_note_invoice_id) {
          throw new ConflictException(
            'This return already has a linked credit note',
          );
        }
        if (
          dto.existing_credit_note_id &&
          (dto.original_invoice_id || dto.amount !== undefined)
        ) {
          throw new BadRequestException(
            'Provide an existing credit note or a new credit request',
          );
        }
        const invoices = manager.getRepository(Invoice);
        const lock =
          this.db.options.type === 'postgres'
            ? { lock: { mode: 'pessimistic_write' as const } }
            : {};
        let originalId: string;
        if (dto.existing_credit_note_id) {
          const existing = await invoices.findOne({
            where: {
              id: dto.existing_credit_note_id,
              organization_id: this.org(actor),
              type: 'credit_note',
            },
            ...lock,
          });
          if (!existing)
            throw new NotFoundException(
              'Credit note not found in this workspace',
            );
          if (
            ['draft', 'cancelled', 'refunded'].includes(existing.status) ||
            !existing.original_invoice_id ||
            (invoiceCents(existing.total_amount) ?? 0n) >= 0n
          ) {
            throw new ConflictException(
              'Only issued credit notes linked to an original invoice can be used',
            );
          }
          const linked = await manager.getRepository(InboundReturn).findOne({
            where: {
              organization_id: this.org(actor),
              credit_note_invoice_id: existing.id,
            },
          });
          if (linked && linked.id !== current.id) {
            throw new ConflictException(
              'This credit note is already linked to another return',
            );
          }
          creditInvoice = existing;
          originalId = existing.original_invoice_id;
        } else {
          if (!dto.original_invoice_id || dto.amount === undefined) {
            throw new BadRequestException(
              'Provide original_invoice_id and amount, or existing_credit_note_id',
            );
          }
          originalId = dto.original_invoice_id;
        }
        const original = await invoices.findOne({
          where: { id: originalId, organization_id: this.org(actor) },
          ...lock,
        });
        if (!original || (original.type && original.type !== 'standard')) {
          throw new NotFoundException(
            'Original standard invoice not found in this workspace',
          );
        }
        if (
          current.purchase_order_id
            ? original.po_id !== current.purchase_order_id
            : !current.supplier_name?.trim() ||
              !original.supplier_name?.trim() ||
              original.supplier_name.trim().toLowerCase() !==
                current.supplier_name.trim().toLowerCase()
        ) {
          throw new ConflictException(
            'Original invoice does not match the return purchase order or supplier',
          );
        }
        if (
          current.credit_currency &&
          current.credit_currency !== (original.currency || 'INR')
        ) {
          throw new ConflictException(
            'Original invoice currency differs from the return claim',
          );
        }
        if (!dto.existing_credit_note_id) {
          creditInvoice = await this.payments.createCreditNote(
            this.org(actor),
            {
              original_invoice_id: originalId,
              amount: dto.amount,
              reason:
                dto.reason?.trim() ||
                `Supplier return ${current.return_number} (${stockQuantity(stockUnits(current.returned_quantity) - stockUnits(current.recovered_quantity || 0))} ${current.unit || 'units'} of ${current.sku})`,
              notes:
                dto.notes?.trim() ||
                `Linked to return ${current.return_number} on receipt ${current.receipt_id}`,
            },
            actor.id,
            manager,
          );
        } else if (
          (creditInvoice.currency || 'INR') !== (original.currency || 'INR')
        ) {
          throw new ConflictException(
            'Credit note currency differs from the original invoice',
          );
        }
        const nextStatus = current.status === 'closed' ? 'closed' : 'credited';
        const amount = Math.abs(Number(creditInvoice.total_amount || 0));
        await this.updateReturn(manager, current, {
          status: nextStatus,
          credit_status: 'credited',
          credit_amount: amount,
          credit_currency:
            creditInvoice.currency || current.credit_currency || 'INR',
          credit_note_invoice_id: creditInvoice.id,
        });
        await this.addEvent(
          manager,
          actor,
          current.id,
          'credited',
          `Linked credit note ${creditInvoice.invoice_number} for ${creditInvoice.currency || ''} ${amount.toFixed(2)}`,
          {
            credit_note_invoice_id: creditInvoice.id,
            invoice_number: creditInvoice.invoice_number,
            amount,
          },
        );
        await manager.getRepository(AuditLog).save({
          organization_id: this.org(actor),
          actor_user_id: actor.id,
          action: 'inbound.return_credit_linked',
          resource_type: 'inbound_return',
          resource_id: current.id,
          metadata: {
            credit_note_invoice_id: creditInvoice.id,
            original_invoice_id: originalId,
          },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This credit note is already linked to another return',
        );
      }
      throw error;
    }

    return {
      return_record: await this.detail(actor, id),
      credit_note: creditInvoice,
    };
  }

  async close(actor: Actor, id: string, dto: CloseReturnDto) {
    await this.db.transaction(async (manager) => {
      const record = await this.getReturn(actor, id, manager, true);
      this.assertVersion(record, dto.version);
      if (['closed', 'cancelled', 'recovered'].includes(record.status)) {
        throw new ConflictException(
          `Return is already '${record.status}'`,
        );
      }
      const canClose =
        record.return_type === 'receipt_reversal' ||
        ['acknowledged', 'credited'].includes(record.status) ||
        dto.force_close;
      if (!canClose) {
        throw new ConflictException(
          'Dispatch and acknowledge the return before closing it, or waive/record settlement notes',
        );
      }
      const nextCreditStatus =
        record.credit_status === 'pending_claim' ? 'waived' : record.credit_status;
      await this.updateReturn(manager, record, {
        status: 'closed',
        credit_status: nextCreditStatus,
        closed_at: new Date(),
      });
      await this.addEvent(
        manager,
        actor,
        record.id,
        'closed',
        `Return closed${dto.notes ? `: ${dto.notes}` : ''}${nextCreditStatus === 'waived' ? ' (pending credit claim marked waived)' : ''}`,
        { credit_status: nextCreditStatus },
      );
    });
    return this.detail(actor, id);
  }

  private async restoreReturnStock(
    manager: EntityManager, actor: Actor, record: InboundReturn,
    reason: string, mode: 'cancelled' | 'recovered',
    qtyUnits = stockUnits(record.returned_quantity),
  ) {
    if (!record.stock_reversed || !Number.isSafeInteger(qtyUnits) || qtyUnits <= 0) {
      throw new ConflictException('This return has no stock movement to restore');
    }
    // Receipt creation takes the receipt lock before the plan lock as well.
    await this.lockReceipt(actor, record.receipt_id, manager);
    const plan = await this.lockPlan(actor, record.plan_id, manager);
    let po: PurchaseOrder | null = null;
    let line: OrderItem | null = null;
    if (record.purchase_order_id) {
      po = await this.lockPo(actor, record.purchase_order_id, manager);
      if (['closed', 'cancelled', 'rejected'].includes(po.status)) {
        throw new ConflictException('The linked purchase order is closed or cancelled; reconcile it before restoring stock');
      }
      if (record.order_line_id) {
        line = await manager.getRepository(OrderItem).findOne({
          where: { id: record.order_line_id, purchase_order_id: po.id },
        });
        if (!line) throw new NotFoundException('Linked purchase order line not found');
        if (stockUnits(line.received_quantity || 0) + qtyUnits > stockUnits(line.quantity)) {
          throw new ConflictException('The purchase order line already received replacement units');
        }
      }
    }
    const item = await this.lockItem(
      actor,
      record.item_id,
      record.warehouse_id,
      manager,
    );

    // If this return reopened the incoming commitment, ensure no subsequent
    // receipt has already consumed that reopened capacity before restoring.
    if (record.reopen_commitment) {
      if (plan.status === 'cancelled') {
        throw new ConflictException('The incoming plan was cancelled; reconcile it before restoring stock');
      }
      const nextAccepted = stockUnits(plan.accepted_quantity) + qtyUnits;
      if (nextAccepted > stockUnits(plan.expected_quantity)) {
        throw new ConflictException(
          'A replacement receipt or plan edit consumed the reopened quantity; cannot cancel automatically',
        );
      }
      if (
        line &&
        stockUnits(line.received_quantity || 0) + qtyUnits >
          stockUnits(line.quantity)
      ) {
        throw new ConflictException(
          'PO line already received replacement units; cannot cancel this return automatically',
        );
      }
      // Trigger-safe ordering: raise plan.accepted_quantity FIRST (lowering
      // required on-order commitment), THEN decrement item.quantity_on_order.
      const nextStatus =
        nextAccepted === stockUnits(plan.expected_quantity)
          ? 'received'
          : nextAccepted > 0
            ? 'partial'
            : 'expected';
      const restoredPlan = await manager.getRepository(InboundPlan).update(
        {
          id: plan.id,
          organization_id: this.org(actor),
          version: plan.version,
        },
        {
          accepted_quantity: stockQuantity(nextAccepted),
          status: nextStatus,
          completed_at: nextStatus === 'received' ? new Date() : null,
          version: plan.version + 1,
        },
      );
      if (restoredPlan.affected !== 1) throw new ConflictException('Incoming plan changed concurrently');
    }

    if (record.stock_reversed) {
      await this.updateItemBalances(
        manager,
        item,
        qtyUnits,
        record.reopen_commitment ? -qtyUnits : 0,
      );
      if (record.lot_id) {
        const lot = await this.lockLot(record.lot_id, item.id, manager);
        if (!lot) {
          throw new ConflictException('The original receipt lot is missing; reconcile it before cancelling');
        }
        if (lot.expiry_date && new Date(lot.expiry_date).toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) {
          throw new ConflictException('The receipt lot has expired; reconcile it through an appropriate stock adjustment');
        }
        const restoredLot = stockUnits(lot.quantity) + qtyUnits;
        if (restoredLot > stockUnits(MAX_STOCK_QUANTITY)) {
          throw new ConflictException('Restored lot quantity exceeds supported capacity');
        }
        await manager.getRepository(InventoryLot).update(lot.id, {
          quantity: stockQuantity(restoredLot),
        });
      }
    }

    if (line && po) {
      const restored = stockUnits(line.received_quantity || 0) + qtyUnits;
      await manager.getRepository(OrderItem).update(line.id, {
        received_quantity: Number(stockQuantity(restored)),
        status:
          restored >= stockUnits(line.quantity)
            ? 'received'
            : restored > 0
              ? 'partially_received'
              : 'pending',
      });
      if (record.reopen_commitment && po.status === 'acknowledged') {
        const remainingLines = await manager
          .getRepository(OrderItem)
          .createQueryBuilder('l')
          .where(
            'l.purchase_order_id = :po AND COALESCE(l.received_quantity, 0) < l.quantity',
            { po: po.id },
          )
          .getCount();
        if (!remainingLines) {
          await manager.getRepository(PurchaseOrder).update(po.id, {
            status: 'received',
          });
        }
      }
    }

    const reverseMovement = await manager
      .getRepository(InventoryMovement)
      .save({
        item_id: item.id,
        warehouse_id: item.warehouse_id,
        movement_type: 'in',
        quantity: stockQuantity(qtyUnits),
        reference: record.return_number,
        reference_type: mode === 'recovered' ? 'inbound_return_recovery' : 'inbound_return_cancel',
        notes: `${mode === 'recovered' ? 'Recovered' : 'Cancelled'} return: ${reason}`.slice(0, 2000),
        performed_by: actor.id,
        status: 'completed',
      });
    return { reverseMovement, plan };
  }

  async cancel(actor: Actor, id: string, dto: CancelReturnDto) {
    await this.db.transaction(async (manager) => {
      const record = await this.getReturn(actor, id, manager, true);
      if (record.status === 'cancelled') return;
      this.assertVersion(record, dto.version);
      if (record.status !== 'requested') {
        throw new ConflictException('Only requested returns before dispatch may be cancelled');
      }
      if (record.credit_note_invoice_id || record.credit_status === 'credited') {
        throw new ConflictException('Cannot cancel a return with a linked credit note');
      }
      const { reverseMovement, plan } = await this.restoreReturnStock(manager, actor, record, dto.reason, 'cancelled');
      await this.updateReturn(manager, record, {
        status: 'cancelled', cancellation_reason: dto.reason, stock_reversed: false,
        reverse_movement_id: reverseMovement.id, closed_at: new Date(),
        credit_status: record.credit_status === 'pending_claim' ? 'waived' : record.credit_status,
      });
      await this.addEvent(manager, actor, record.id, 'cancelled',
        `Return cancelled before dispatch; stock restored. Reason: ${dto.reason}`,
        { reverse_movement_id: reverseMovement.id });
      await this.addPlanEvent(manager, actor, plan.id, 'return_cancelled',
        `${record.return_number} cancelled; stock restored`, { return_id: record.id });
    });
    return this.detail(actor, id);
  }

  async recover(actor: Actor, id: string, dto: RecoverReturnDto) {
    if (dto.physical_return_confirmed !== true || dto.no_credit_confirmed !== true ||
        typeof dto.reason !== 'string' || dto.reason.trim().length < 3) {
      throw new BadRequestException('Confirm physical receipt, absence of credit, and provide a reason');
    }
    const reason = dto.reason.trim();
    const hasQuantity = dto.quantity !== undefined;
    if (hasQuantity !== Boolean(dto.client_request_id)) {
      throw new BadRequestException('Provide both quantity and client_request_id for a recovery request');
    }
    if (hasQuantity && (!Number.isFinite(dto.quantity) || stockUnits(dto.quantity!) <= 0 ||
        stockQuantity(stockUnits(dto.quantity!)) !== dto.quantity || dto.quantity! > MAX_STOCK_QUANTITY)) {
      throw new BadRequestException('Recovery quantity must be a positive supported value');
    }
    try {
      await this.db.transaction(async manager => {
        const record = await this.getReturn(actor, id, manager, true);
        const recoveries = manager.getRepository(InboundReturnRecovery);
        if (dto.client_request_id) {
          const existing = await recoveries.findOne({ where: {
            organization_id: this.org(actor), client_request_id: dto.client_request_id,
          } });
          if (existing) {
            if (existing.return_id !== id || stockUnits(existing.quantity) !== stockUnits(dto.quantity!) || existing.reason !== reason) {
              throw new ConflictException('Recovery request ID was used with different details');
            }
            return;
          }
        } else if (record.status === 'recovered') {
          return;
        }
        this.assertVersion(record, dto.version);
        if (record.return_type !== 'supplier_return' || !['dispatched', 'acknowledged'].includes(record.status)) {
          throw new ConflictException('Only dispatched or acknowledged supplier returns can be recovered');
        }
        if (record.credit_note_invoice_id || record.credit_status === 'credited') {
          throw new ConflictException('Reverse the linked credit note through finance before reconciling this return');
        }
        const alreadyRecovered = stockUnits(record.recovered_quantity || 0);
        if (!dto.client_request_id && alreadyRecovered) {
          throw new ConflictException('Use a recovery request ID after a partial recovery');
        }
        const remaining = stockUnits(record.returned_quantity) - alreadyRecovered;
        const quantity = hasQuantity ? stockUnits(dto.quantity!) : remaining;
        if (quantity <= 0 || quantity > remaining) {
          throw new ConflictException('Recovery exceeds the remaining returned quantity');
        }
        if (record.order_line_id && quantity % 10000 !== 0) {
          throw new BadRequestException('PO-linked recoveries must use whole units');
        }
        const { reverseMovement, plan } = await this.restoreReturnStock(manager, actor, record, reason, 'recovered', quantity);
        const complete = quantity === remaining;
        const cents = record.credit_amount == null ? undefined : invoiceCents(record.credit_amount);
        const remainingCredit = cents === undefined ? undefined :
          Number((cents * BigInt(remaining - quantity) + BigInt(Math.floor(remaining / 2))) / BigInt(remaining)) / 100;
        await this.updateReturn(manager, record, {
          recovered_quantity: stockQuantity(alreadyRecovered + quantity),
          ...(complete ? { status: 'recovered' as const, stock_reversed: false, closed_at: new Date(),
            credit_status: record.credit_status === 'pending_claim' ? 'waived' as const : record.credit_status } : {}),
          ...(remainingCredit === undefined ? {} : { credit_amount: remainingCredit }),
          reverse_movement_id: reverseMovement.id,
        });
        const recovery = await recoveries.save({
          organization_id: this.org(actor), return_id: record.id,
          client_request_id: dto.client_request_id || randomUUID(), quantity: stockQuantity(quantity),
          movement_id: reverseMovement.id, actor_id: actor.id, reason,
        });
        await this.addEvent(manager, actor, record.id, complete ? 'recovered' : 'partially_recovered',
          `Restored ${stockQuantity(quantity)} units from supplier return. Reason: ${reason}`,
          { recovery_id: recovery.id, quantity: stockQuantity(quantity), reverse_movement_id: reverseMovement.id,
            physical_return_confirmed: true, no_credit_confirmed: true });
        await this.addPlanEvent(manager, actor, plan.id, 'return_recovered',
          `${record.return_number}: ${stockQuantity(quantity)} units restored`, { return_id: record.id, recovery_id: recovery.id });
        await manager.getRepository(AuditLog).save({
          organization_id: this.org(actor), actor_user_id: actor.id, action: 'inbound.return_recovered',
          resource_type: 'inbound_return', resource_id: record.id,
          metadata: { recovery_id: recovery.id, quantity: stockQuantity(quantity), movement_id: reverseMovement.id },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Recovery request ID was already used');
      throw error;
    }
    return this.detail(actor, id);
  }

  async events(actor: Actor, id: string, page = 1) {
    const record = await this.getReturn(actor, id);
    const [items, total] = await this.db
      .getRepository(InboundReturnEvent)
      .findAndCount({
        where: { return_id: record.id, organization_id: this.org(actor) },
        order: { created_at: 'DESC', id: 'DESC' },
        take: 30,
        skip: (page - 1) * 30,
      });
    return { items, total, page, pages: Math.ceil(total / 30) };
  }

  async followUpTask(actor: Actor, id: string) {
    const record = await this.getReturn(actor, id);
    return this.operations.create(
      actor,
      {
        title: `Follow up supplier return ${record.return_number}`.slice(0, 200),
        description: `${record.sku} (${record.returned_quantity} ${record.unit || 'units'}) — ${record.reason_category}. Supplier: ${record.supplier_name || 'N/A'}. Status: ${record.status}; Credit: ${record.credit_status}. ${record.reason_notes}`,
        priority: record.credit_status === 'pending_claim' ? 'high' : 'normal',
        due_at: record.expected_resolution_date
          ? new Date(`${record.expected_resolution_date}T17:00:00Z`).toISOString()
          : undefined,
        resource_type: 'inbound_return',
        resource_id: record.id,
      },
      `inbound_return:${record.id}`,
    );
  }

  async exportCsv(actor: Actor, q: ReturnQueryDto) {
    const rows = await this.buildListQuery(actor, q)
      .orderBy('ret.created_at', 'DESC')
      .addOrderBy('ret.id', 'DESC')
      .take(EXPORT_LIMIT + 1)
      .getMany();
    const truncated = rows.length > EXPORT_LIMIT;
    const data = rows.slice(0, EXPORT_LIMIT).map((r) => this.decorate(r));
    const content = serializeCsv(
      [
        { header: 'Return Number', key: 'return_number' },
        { header: 'Type', key: 'return_type' },
        { header: 'Status', key: 'status' },
        { header: 'PO Number', key: 'po_number' },
        { header: 'SKU', key: 'sku' },
        { header: 'Item', key: 'item_name' },
        { header: 'Warehouse', key: 'warehouse_name' },
        { header: 'Supplier', key: 'supplier_name' },
        { header: 'Returned Qty', key: 'returned_quantity' },
        { header: 'Unit', key: 'unit' },
        { header: 'Reopened Commitment', key: (r) => (r.reopen_commitment ? 'Yes' : 'No') },
        { header: 'Reason Category', key: 'reason_category' },
        { header: 'Reason Notes', key: 'reason_notes' },
        { header: 'Carrier', key: 'carrier' },
        { header: 'Tracking Ref', key: 'tracking_reference' },
        { header: 'Supplier RMA Ref', key: 'supplier_rma_reference' },
        { header: 'Credit Status', key: 'credit_status' },
        { header: 'Credit Amount', key: 'credit_amount' },
        { header: 'Credit Currency', key: 'credit_currency' },
        { header: 'Expected Resolution', key: 'expected_resolution_date' },
        { header: 'Overdue', key: (r) => (r.overdue ? 'Yes' : 'No') },
        { header: 'Requested By', key: 'requester_name' },
        { header: 'Created At', key: 'created_at' },
      ],
      data as unknown as Record<string, unknown>[],
    );
    await this.db.getRepository(AuditLog).save({
      organization_id: this.org(actor),
      actor_user_id: actor.id,
      action: 'inbound.returns_exported',
      resource_type: 'inbound_return',
      resource_id: 'export',
      metadata: { count: data.length, truncated },
    });
    return { filename: csvFilename('inbound-returns'), content, count: data.length, truncated };
  }
}
