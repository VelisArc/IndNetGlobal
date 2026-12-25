import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager } from 'typeorm';
import { GatewayOrderEntity } from './entities';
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
