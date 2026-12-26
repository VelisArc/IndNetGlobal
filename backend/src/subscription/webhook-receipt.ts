import { ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LessThan, Repository } from 'typeorm';
import { RazorpayWebhookEvent } from './entities/razorpay-webhook-event.entity';

const PROCESSING_TIMEOUT_MS = 15 * 60_000;

type ReceiptInput = Pick<RazorpayWebhookEvent, 'event_id' | 'event_type' | 'order_id' | 'payment_id'>;

/** A fresh row ID fences completion and cleanup from an expired attempt. */
export async function claimWebhookReceipt(repo: Repository<RazorpayWebhookEvent>, input: ReceiptInput):
  Promise<{ id: string } | { duplicate: 'processed' | 'rejected' }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const id = randomUUID();
    try {
      await repo.insert({ ...input, id, status: 'processing' });
      return { id };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== '23505' && code !== 'SQLITE_CONSTRAINT_UNIQUE') throw error;
    }
    const existing = await repo.findOneBy({ event_id: input.event_id });
    if (existing?.status === 'processed' || existing?.status === 'rejected') {
      return { duplicate: existing.status };
    }
    if (!existing || existing.status !== 'processing') continue;
    const cutoff = new Date(Date.now() - PROCESSING_TIMEOUT_MS);
    if (new Date(existing.received_at).getTime() >= cutoff.getTime()) {
      throw new ServiceUnavailableException('Webhook is still processing; retry later');
    }
    // Only one contender may remove the expired receipt. A late worker can
    // finish only its old row, and subscription activation is independently idempotent.
    await repo.delete({ id: existing.id, status: 'processing', received_at: LessThan(cutoff) });
  }
  throw new ServiceUnavailableException('Webhook receipt changed; retry later');
}

export async function completeWebhookReceipt(repo: Repository<RazorpayWebhookEvent>, id: string,
  status: 'processed' | 'rejected') {
  const result = await repo.update({ id, status: 'processing' }, { status, processed_at: new Date() });
  if (result.affected !== 1) throw new ServiceUnavailableException('Webhook claim expired; retry later');
}
