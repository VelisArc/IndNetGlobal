import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager } from 'typeorm';
import { GatewayOrderEntity, PaymentTransaction } from './entities';
import { GatewayRefund, GatewayRefundStatus } from './entities/gateway-refund.entity';
import { invoiceCents } from './invoice-money';
import { coordinatedTransaction } from '../utils/database-transaction';

/** Coordinates provider calls through durable reservations on the gateway order. */
export class GatewayRefundLedger {
  constructor(private readonly manager: EntityManager) {}

  private transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return coordinatedTransaction(this.manager, work);
  }

  private async lockOrder(manager: EntityManager, org: string, orderId: string) {
    if (!org || !orderId) throw new BadRequestException('Workspace and order are required');
    const repo = manager.getRepository(GatewayOrderEntity);
    const locked = await repo.createQueryBuilder().update().set({ status: () => '"status"' })
      .where('organization_id = :org AND order_id = :orderId', { org, orderId }).execute();
    if (!locked.affected) throw new NotFoundException('Gateway order not found');
    const order = await repo.findOneBy({ organization_id: org, order_id: orderId });
    if (!order) throw new NotFoundException('Gateway order not found');
    return order;
  }

  private legacyCents(order: GatewayOrderEntity, processedOnly = false): bigint {
    const legacy = Array.isArray(order.metadata?.refunds) ? order.metadata.refunds : [];
    return legacy.reduce((sum: bigint, row: any) => {
      if (row?.status === 'failed' || (processedOnly && !['processed', 'completed'].includes(row?.status))) return sum;
      const cents = invoiceCents(row?.amount);
      if (cents === undefined) throw new ConflictException('Legacy refund requires finance review');
      return sum + cents;
    }, 0n);
  }

  async reserve(org: string, orderId: string, input: { amount: number; reason: string; request_id?: string }, actor?: string) {
    const amount = invoiceCents(input.amount);
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    const requestId = typeof input.request_id === 'string' ? input.request_id.toLowerCase() : input.request_id == null ? randomUUID() : '';
    if (amount === undefined || amount <= 0n || !reason || reason.length > 1000 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      throw new BadRequestException('Valid refund amount, reason and request UUID are required');
    }
    return this.transaction(async manager => {
      const order = await this.lockOrder(manager, org, orderId);
      const repo = manager.getRepository(GatewayRefund);
      const prior = await repo.findOneBy({ gateway_order_id: order.id, request_id: requestId });
      if (prior) {
        if (invoiceCents(prior.amount) !== amount || prior.reason !== reason)
          throw new ConflictException('Refund request ID was used with different details');
        return { order, refund: prior, fresh: false };
      }
      if (order.status !== 'captured') throw new BadRequestException('Only captured orders can be refunded');
      if (!['razorpay', 'payu', 'bank_transfer', 'upi', 'manual'].includes(order.provider))
        throw new BadRequestException('Unsupported refund provider');
      if (order.provider === 'razorpay' && !order.metadata?.captured_payment_id)
        throw new BadRequestException('Captured Razorpay payment ID is required');
      if (order.provider === 'payu' && !(order.metadata?.captured_payment_id || order.metadata?.mihpayid || order.metadata?.payu_payment_id))
        throw new BadRequestException('Captured PayU payment ID is required');
      const total = invoiceCents(order.amount);
      if (total === undefined) throw new ConflictException('Gateway order amount requires review');
      const entries = await repo.findBy({ gateway_order_id: order.id });
      const reserved = entries.reduce((sum, row) => {
        const cents = invoiceCents(row.amount);
        if (cents === undefined) throw new ConflictException('Refund amount requires review');
        return row.status === 'failed' ? sum : sum + cents;
      }, this.legacyCents(order));
      if (reserved + amount > total) throw new BadRequestException('Refund exceeds the remaining refundable amount');
      const refund = await repo.save(repo.create({ organization_id: org, gateway_order_id: order.id,
        request_id: requestId, amount: Number(amount) / 100, currency: order.currency, provider: order.provider,
        reason, status: 'processing', created_by: actor || null, provider_refund_id: null,
        reconciled_by: null, reconciled_at: null, reconciliation_evidence: null }));
      return { order, refund, fresh: true };
    });
  }

  async update(org: string, orderId: string, refundId: string, change: {
    status: GatewayRefundStatus; providerId?: string | null; actor?: string; evidence?: string;
  }) {
    return this.transaction(async manager => {
      const order = await this.lockOrder(manager, org, orderId);
      const repo = manager.getRepository(GatewayRefund);
      const refund = await repo.findOneBy({ id: refundId, organization_id: org, gateway_order_id: order.id });
      if (!refund) throw new NotFoundException('Refund not found');
      // A signed provider notification may arrive before the initiating HTTP call returns.
      if (!change.evidence && refund.reconciled_by === 'provider:razorpay' &&
          ['processed', 'failed'].includes(refund.status)) {
        if (change.providerId && refund.provider_refund_id !== change.providerId)
          throw new ConflictException('Provider refund identity changed');
        return refund;
      }
      const manual = Boolean(change.evidence);
      if (manual) {
        if (!['processed', 'failed'].includes(change.status) || !change.actor)
          throw new BadRequestException('Reconciliation requires a final status and actor');
        if (refund.status === change.status && refund.reconciled_at) return refund;
        if (!['pending', 'review_required', 'processing'].includes(refund.status))
          throw new ConflictException('Refund is already final');
        if (refund.status === 'processing' && Date.now() - new Date(refund.created_at).getTime() < 30 * 60 * 1000)
          throw new ConflictException('A recent provider request is still processing');
        refund.reconciled_by = change.actor;
        refund.reconciled_at = new Date();
        refund.reconciliation_evidence = change.evidence!;
      } else if (refund.status !== 'processing') {
        throw new ConflictException('Refund is no longer processing');
      }
      refund.status = change.status;
      if (change.providerId) refund.provider_refund_id = change.providerId.slice(0, 200);
      await repo.save(refund);
      const entries = await repo.findBy({ gateway_order_id: order.id });
      const processed = entries.filter(row => row.status === 'processed')
        .reduce((sum, row) => sum + (invoiceCents(row.amount) ?? 0n), this.legacyCents(order, true));
      const total = invoiceCents(order.amount);
      if (total !== undefined && processed >= total) {
        await manager.getRepository(GatewayOrderEntity).update(order.id, { status: 'refunded' });
      }
      return refund;
    });
  }

  /** Apply a verified Razorpay refund notification using provider and local identities. */
  async settleRazorpay(input: { orderId: string; paymentId: string; refundId: string; localId?: string;
    amount: number; currency: string; status: 'processed' | 'failed' },
    audit?: (manager: EntityManager, org: string, refundId: string) => Promise<unknown>) {
    return this.transaction(async manager => {
      const orders = await manager.getRepository(GatewayOrderEntity).find({
        where: { order_id: input.orderId, provider: 'razorpay' }, take: 2,
      });
      if (!orders.length) return { matched: false, changed: false };
      if (orders.length !== 1) throw new ConflictException('Ambiguous gateway order');
      const order = await this.lockOrder(manager, orders[0].organization_id, input.orderId);
      const repo = manager.getRepository(GatewayRefund);
      const byProvider = await repo.findOneBy({ gateway_order_id: order.id, provider_refund_id: input.refundId });
      const byLocal = input.localId ? await repo.findOneBy({ id: input.localId, gateway_order_id: order.id }) : null;
      if (byProvider && byLocal && byProvider.id !== byLocal.id) throw new ConflictException('Conflicting refund identities');
      const refund = byProvider || byLocal;
      if (!refund) return { matched: false, changed: false };
      const cents = invoiceCents(refund.amount);
      if (refund.provider !== 'razorpay' || order.metadata?.captured_payment_id !== input.paymentId ||
          refund.currency.toUpperCase() !== input.currency.toUpperCase() || cents === undefined ||
          cents !== BigInt(input.amount) || (refund.provider_refund_id && refund.provider_refund_id !== input.refundId))
        throw new ConflictException('Provider refund details do not match the ledger');
      if (['processed', 'failed'].includes(refund.status)) {
        if (refund.status !== input.status) throw new ConflictException('Conflicting final refund outcome');
        return { matched: true, changed: false };
      }
      refund.status = input.status; refund.provider_refund_id = input.refundId;
      refund.reconciled_by = 'provider:razorpay'; refund.reconciled_at = new Date();
      refund.reconciliation_evidence = 'Razorpay signed refund.' + input.status + ' ' + input.refundId;
      await repo.save(refund);
      const entries = await repo.findBy({ gateway_order_id: order.id });
      const processed = entries.filter(row => row.status === 'processed')
        .reduce((sum, row) => sum + (invoiceCents(row.amount) ?? 0n), this.legacyCents(order, true));
      const total = invoiceCents(order.amount);
      if (total !== undefined && processed >= total)
        await manager.getRepository(GatewayOrderEntity).update(order.id, { status: 'refunded' });
      // Synchronize an already-linked finance refund and its original payment.
      const finance = manager.getRepository(PaymentTransaction);
      const linked = await finance.findOneBy({ organization_id: order.organization_id, gateway_refund_id: refund.id });
      if (linked && linked.reference_transaction_id) {
        const lock = await finance.createQueryBuilder().update().set({ status: () => '"status"' })
          .where('id = :id AND organization_id = :org', { id: linked.reference_transaction_id, org: order.organization_id }).execute();
        if (!lock.affected) throw new ConflictException('Original finance payment is missing');
        linked.status = input.status === 'processed' ? 'completed' : 'failed';
        await finance.save(linked);
        const original = await finance.findOneByOrFail({ id: linked.reference_transaction_id, organization_id: order.organization_id });
        const rows = await finance.findBy({ reference_transaction_id: original.id, transaction_type: 'refund' });
        const completed = rows.filter(row => row.status === 'completed')
          .reduce((sum, row) => sum + (invoiceCents(Math.abs(Number(row.amount))) ?? 0n), 0n);
        const paid = invoiceCents(original.amount);
        if (paid !== undefined && completed > 0n) {
          original.status = completed >= paid ? 'refunded' : 'partial';
          await finance.save(original);
        }
      }
      if (audit) await audit(manager, order.organization_id, refund.id);
      return { matched: true, changed: true, org: order.organization_id, refundId: refund.id };
    });
  }

  async list(org: string, orderId: string) {
    if (!org) throw new BadRequestException('Workspace required');
    const order = await this.manager.getRepository(GatewayOrderEntity)
      .findOneBy({ organization_id: org, order_id: orderId });
    if (!order) throw new NotFoundException('Gateway order not found');
    return this.manager.getRepository(GatewayRefund).find({
      where: { organization_id: org, gateway_order_id: order.id }, order: { created_at: 'DESC', id: 'DESC' },
    });
  }
}
