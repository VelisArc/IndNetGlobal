import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PaymentTransaction } from '../payment/entities';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { invoiceCents } from '../payment/invoice-money';
import { coordinatedTransaction } from '../utils/database-transaction';

/** Reserves the finance ledger before dispatching a gateway refund. */
export class AdminRefundCoordinator {
  constructor(private readonly repo: Repository<PaymentTransaction>, private readonly gateway: PaymentGatewayService,
    private readonly audit: AuditService) {}

  private transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return coordinatedTransaction(this.repo.manager, work);
  }

  private async lock(manager: EntityManager, id: string) {
    const repo = manager.getRepository(PaymentTransaction);
    const result = await repo.createQueryBuilder().update().set({ status: () => '"status"' })
      .where('id = :id', { id }).execute();
    if (!result.affected) throw new NotFoundException('Transaction not found');
    const txn = await repo.findOneBy({ id });
    if (!txn) throw new NotFoundException('Transaction not found');
    return { repo, txn };
  }

  private async refresh(repo: Repository<PaymentTransaction>, txn: PaymentTransaction) {
    const rows = await repo.findBy({ reference_transaction_id: txn.id, transaction_type: 'refund' });
    const completed = rows.filter(row => row.status === 'completed')
      .reduce((sum, row) => sum + (invoiceCents(Math.abs(Number(row.amount))) ?? 0n), 0n);
    const total = invoiceCents(txn.amount);
    if (total !== undefined && completed > 0n) {
      txn.status = completed >= total ? 'refunded' : 'partial';
      await repo.save(txn);
    }
    return txn;
  }

  async process(id: string, input: { reason: string; amount?: number; request_id?: string }, actor: string) {
    const reason = typeof input?.reason === 'string' ? input.reason.trim() : '';
    const requestId = input?.request_id == null ? randomUUID() : String(input.request_id).toLowerCase();
    if (!reason || reason.length > 1000 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId))
      throw new BadRequestException('A reason and valid request UUID are required');
    const reservation = await this.transaction(async manager => {
      const { repo, txn } = await this.lock(manager, id);
      const prior = await repo.findOneBy({ reference_transaction_id: id, refund_request_id: requestId });
      if (prior) {
        const amount = invoiceCents(Math.abs(Number(prior.amount)));
        if (!prior.notes?.startsWith(`Admin refund: ${JSON.stringify(reason)}\n`) ||
          (input.amount != null && invoiceCents(input.amount) !== amount))
          throw new ConflictException('Refund request ID was used with different details');
        return { txn, refund: prior };
      }
      if (txn.transaction_type === 'refund' || !['completed', 'partial'].includes(txn.status))
        throw new BadRequestException('Only completed payments can be refunded');
      const total = invoiceCents(txn.amount);
      const previous = await repo.findBy({ reference_transaction_id: id, transaction_type: 'refund' });
      const reserved = previous.filter(row => row.status !== 'failed').reduce((sum, row) => {
        const cents = invoiceCents(Math.abs(Number(row.amount)));
        if (cents === undefined) throw new ConflictException('Existing refund requires review');
        return sum + cents;
      }, 0n);
      const amount = input.amount == null ? (total === undefined ? undefined : total - reserved) : invoiceCents(input.amount);
      if (total === undefined || amount === undefined || amount <= 0n || reserved + amount > total)
        throw new BadRequestException('Refund exceeds the available payment balance or is invalid');
      const refund = await repo.save(repo.create({ organization_id: txn.organization_id, invoice_id: txn.invoice_id,
        po_id: txn.po_id, amount: -Number(amount) / 100, currency: txn.currency, payment_method: txn.payment_method,
        transaction_type: 'refund', transaction_reference: `REF-${requestId}`, reference: txn.reference,
        reference_transaction_id: id, refund_request_id: requestId, gateway_refund_id: null,
        status: 'pending', notes: `Admin refund: ${JSON.stringify(reason)}\n`, payment_date: new Date() }));
      return { txn, refund };
    });
    const { txn, refund } = reservation;
    let gatewayRefund: any = null;
    if (refund.status === 'failed') throw new ConflictException('This refund request failed. Start a new request after reviewing the outcome.');
    if (refund.status !== 'pending' || refund.gateway_refund_id) {
      if (refund.gateway_refund_id && refund.reference) {
        gatewayRefund = (await this.gateway.listGatewayRefunds(txn.organization_id, refund.reference))
          .find(row => row.refund_id === refund.gateway_refund_id) || null;
      }
      return { success: true, transaction: txn, refund, manual: !refund.gateway_refund_id, gateway: gatewayRefund };
    }
    try {
      gatewayRefund = await this.gateway.refundForLedgerTransaction(txn.organization_id,
        { transaction_reference: txn.transaction_reference, reference: txn.reference },
        { amount: Math.abs(Number(refund.amount)), reason, request_id: requestId }, actor);
      if (gatewayRefund && ['processing', 'review_required'].includes(gatewayRefund.status))
        throw new ConflictException('Gateway refund requires reconciliation before retrying');
    } catch (error) {
      // A validation rejection before a gateway reservation is safe to release.
      // Transport failures and existing gateway reservations remain pending for review.
      if (error instanceof HttpException && [400, 404].includes(error.getStatus())) {
        try {
          const order = await this.gateway.findOrderForLedgerTransaction(txn.organization_id, txn);
          const entries = order ? await this.gateway.listGatewayRefunds(txn.organization_id, order.order_id) : [];
          if (!entries.some(row => row.request_id === requestId)) {
            await this.transaction(async manager => {
              const { repo } = await this.lock(manager, id);
              await repo.update({ id: refund.id, status: 'pending', gateway_refund_id: IsNull() }, { status: 'failed' });
            });
          }
        } catch { /* Preserve the reservation when its outcome cannot be established. */ }
      }
      await this.audit.log({ organization_id: txn.organization_id, actor_user_id: actor,
        action: 'payment.admin_refund_pending', resource_type: 'payment_transaction', resource_id: id,
        metadata: { request_id: requestId, refund_transaction_id: refund.id } });
      throw error;
    }
    const status = !gatewayRefund || gatewayRefund.status === 'processed' ? 'completed'
      : gatewayRefund.status === 'failed' ? 'failed' : 'pending';
    const saved = await this.transaction(async manager => {
      const { repo, txn: locked } = await this.lock(manager, id);
      const row = await repo.findOneByOrFail({ id: refund.id });
      if (row.status === 'pending' && !row.gateway_refund_id) {
        row.status = status;
        row.gateway_refund_id = gatewayRefund?.refund_id || null;
        row.reference = gatewayRefund?.order_id || row.reference;
        row.notes = `Admin refund: ${JSON.stringify(reason)}\n${gatewayRefund ? `Gateway ${gatewayRefund.provider} refund ${gatewayRefund.refund_id}: ${gatewayRefund.status}` : 'Manual ledger entry'}`;
        await repo.save(row);
      }
      await this.refresh(repo, locked);
      return { refund: row, transaction: locked };
    });
    await this.audit.log({ organization_id: txn.organization_id, actor_user_id: actor, action: 'payment.admin_refund',
      resource_type: 'payment_transaction', resource_id: id, metadata: { reason, refund_transaction_id: refund.id,
        gateway_refund_id: gatewayRefund?.refund_id, status } });
    return { success: true, ...saved, manual: !gatewayRefund, gateway: gatewayRefund };
  }

  async list(id: string) {
    const txn = await this.repo.findOneBy({ id });
    if (!txn) throw new NotFoundException('Transaction not found');
    const order = await this.gateway.findOrderForLedgerTransaction(txn.organization_id, txn);
    return order ? this.gateway.listGatewayRefunds(txn.organization_id, order.order_id) : [];
  }

  async reconcile(id: string, refundId: string, input: { status: 'processed' | 'failed'; evidence: string; provider_refund_id?: string }, actor: string) {
    const txn = await this.repo.findOneBy({ id });
    if (!txn) throw new NotFoundException('Transaction not found');
    const order = await this.gateway.findOrderForLedgerTransaction(txn.organization_id, txn);
    if (!order) throw new NotFoundException('Gateway order not found');
    const refund = await this.gateway.reconcileGatewayRefund(txn.organization_id, order.order_id, refundId, input, actor);
    await this.transaction(async manager => {
      const { repo, txn: locked } = await this.lock(manager, id);
      const row = await repo.findOneBy({ reference_transaction_id: id, gateway_refund_id: refundId }) ||
        await repo.findOneBy({ reference_transaction_id: id, refund_request_id: refund.request_id });
      if (row) {
        row.gateway_refund_id = refundId; row.reference = order.order_id;
        row.status = refund.status === 'processed' ? 'completed' : 'failed';
        await repo.save(row); await this.refresh(repo, locked);
      }
    });
    return refund;
  }
}
