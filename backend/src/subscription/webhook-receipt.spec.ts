import { ServiceUnavailableException } from '@nestjs/common';
import { claimWebhookReceipt, completeWebhookReceipt } from './webhook-receipt';

describe('webhook receipt claims', () => {
  const input = { event_id: 'event', event_type: 'payment.captured', order_id: 'order', payment_id: 'payment' };
  const duplicate = { code: '23505' };
  const repository = () => ({ insert: jest.fn().mockResolvedValue({}), findOneBy: jest.fn(), delete: jest.fn() });

  it('returns terminal results without taking another claim', async () => {
    const repo = repository();
    repo.insert.mockRejectedValue(duplicate);
    repo.findOneBy.mockResolvedValue({ status: 'rejected' });
    await expect(claimWebhookReceipt(repo as any, input)).resolves.toEqual({ duplicate: 'rejected' });
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('asks the provider to retry while a claim is active', async () => {
    const repo = repository();
    repo.insert.mockRejectedValue(duplicate);
    repo.findOneBy.mockResolvedValue({ id: 'old', status: 'processing', received_at: new Date() });
    await expect(claimWebhookReceipt(repo as any, input)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('replaces an expired claim with a new fenced row', async () => {
    const repo = repository();
    repo.insert.mockRejectedValueOnce(duplicate);
    repo.findOneBy.mockResolvedValue({ id: 'old', status: 'processing', received_at: new Date(0) });
    const result = await claimWebhookReceipt(repo as any, input);
    expect(result).toEqual({ id: expect.any(String) });
    expect(repo.delete).toHaveBeenCalledWith(expect.objectContaining({ id: 'old', status: 'processing' }));
    expect(repo.insert).toHaveBeenCalledTimes(2);
    expect(repo.insert.mock.calls[0][0].id).not.toBe(repo.insert.mock.calls[1][0].id);
  });

  it('does not acknowledge completion after another attempt replaced the claim', async () => {
    const repo = { update: jest.fn().mockResolvedValue({ affected: 0 }) };
    await expect(completeWebhookReceipt(repo as any, 'old', 'processed'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(repo.update).toHaveBeenCalledWith({ id: 'old', status: 'processing' }, expect.any(Object));
  });
});
