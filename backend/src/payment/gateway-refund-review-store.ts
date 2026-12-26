import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { EntityManager } from 'typeorm';
import { coordinatedTransaction } from '../utils/database-transaction';
import { GatewayRefundReview } from './entities/gateway-refund-review.entity';

export interface VerifiedRefundEvent {
  orderId: string; paymentId: string; refundId: string; localId?: string;
  amount: number; currency: string; status: 'processed' | 'failed';
}

/** Platform review of signed events that cannot safely be applied to the ledger. */
export class GatewayRefundReviewStore {
  constructor(private readonly manager: EntityManager) {}

  async record(event: VerifiedRefundEvent, reason: 'unmatched' | 'conflict') {
    const fingerprint = createHash('sha256').update(JSON.stringify([
      'razorpay', event.orderId, event.paymentId, event.refundId, event.localId ?? null,
      event.amount, event.currency, event.status,
    ])).digest('hex');
    await this.manager.getRepository(GatewayRefundReview).createQueryBuilder().insert().values({
      event_fingerprint: fingerprint, provider: 'razorpay', provider_order_id: event.orderId,
      provider_payment_id: event.paymentId, provider_refund_id: event.refundId,
      local_refund_id: event.localId ?? null, amount_minor: String(event.amount), currency: event.currency,
      outcome: event.status, reason, status: 'open',
    }).orIgnore().execute();
  }

  async list(status: string = 'open', page = 1, limit = 50) {
    if (!['open', 'reviewed', 'all'].includes(status) || !Number.isSafeInteger(page) || page < 1 ||
        page > 100000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw new BadRequestException('Invalid review queue filters');
    const [items, total] = await this.manager.getRepository(GatewayRefundReview).findAndCount({
      where: status === 'all' ? {} : { status: status as 'open' | 'reviewed' },
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { items, total, page, limit };
  }

  async review(id: string, actor: string, evidence: string,
    audit: (manager: EntityManager) => Promise<unknown>) {
    const note = typeof evidence === 'string' ? evidence.trim() : '';
    if (!actor || note.length < 5 || note.length > 2000)
      throw new BadRequestException('Reviewer and evidence are required');
    return coordinatedTransaction(this.manager, async manager => {
      const repo = manager.getRepository(GatewayRefundReview);
      const result = await repo.createQueryBuilder().update().set({
        status: 'reviewed', reviewed_by: actor, review_evidence: note, reviewed_at: new Date(),
      }).where('id = :id AND status = :status', { id, status: 'open' }).execute();
      if (!result.affected) {
        if (!await repo.findOneBy({ id })) throw new NotFoundException('Refund review not found');
        throw new ConflictException('Refund event has already been reviewed');
      }
      await audit(manager);
      return repo.findOneByOrFail({ id });
    });
  }
}
