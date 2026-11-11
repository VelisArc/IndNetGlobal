import { SubscriptionService } from './subscription.service';

describe('SubscriptionService Razorpay webhook idempotency', () => {
  let service: SubscriptionService;
  let webhookRepo: any;
  let subRepo: any;
  let auditService: any;
  let gateway: any;

  const payload = JSON.stringify({
    event: 'payment.failed',
    payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1' } } },
  });

  beforeEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'test-secret';
    webhookRepo = {
      insert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
    };
    subRepo = { findOne: jest.fn().mockResolvedValue(null) };
    auditService = { log: jest.fn() };
    gateway = { verifyWebhookSignature: jest.fn().mockResolvedValue(true) };

    service = new SubscriptionService(
      subRepo,
      {} as any,
      webhookRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      auditService,
      gateway,
      {} as any,
    );
  });

  it('acknowledges a repeated event without processing it twice', async () => {
    webhookRepo.insert.mockRejectedValue({ code: '23505' });

    await expect(
      service.handleRazorpayWebhook(payload, 'sig', 'evt-duplicate'),
    ).resolves.toEqual({ received: true });

    expect(webhookRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        event_id: 'evt-duplicate',
        status: 'processing',
      }),
    );
    expect(webhookRepo.update).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it('records a processed event after handling it', async () => {
    await service.handleRazorpayWebhook(payload, 'sig', 'evt-new');

    expect(webhookRepo.update).toHaveBeenCalledWith(
      { event_id: 'evt-new' },
      expect.objectContaining({ status: 'processed' }),
    );
  });

  it('removes the receipt when processing fails so the provider can retry', async () => {
    subRepo.findOne.mockRejectedValue(new Error('database down'));
    const captured = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_1',
            order_id: 'order_1',
            notes: { org_id: 'org-1' },
            amount: 100,
            status: 'captured',
          },
        },
      },
    });

    await expect(
      service.handleRazorpayWebhook(captured, 'sig', 'evt-retry'),
    ).rejects.toThrow('database down');

    expect(webhookRepo.delete).toHaveBeenCalledWith({ event_id: 'evt-retry' });
  });

  describe('PayU webhook idempotency & processing', () => {
    beforeEach(() => {
      process.env.PAYU_MERCHANT_SALT = 'test-salt';
      gateway.verifyPayUWebhookHash = jest.fn().mockReturnValue(true);
      gateway.handlePayUWebhookStatus = jest.fn().mockResolvedValue(undefined);
    });

    it('acknowledges duplicate PayU webhook events idempotently', async () => {
      webhookRepo.insert.mockRejectedValue({ code: '23505' });

      const res = await service.handlePayUWebhook({
        txnid: 'tx_123',
        mihpayid: 'payu_456',
        status: 'success',
        hash: 'validhash',
      });

      expect(res).toEqual({ status: 'success', message: 'Event already processed' });
      expect(webhookRepo.insert).toHaveBeenCalled();
      expect(webhookRepo.update).not.toHaveBeenCalled();
    });

    it('processes successful PayU webhook and updates status', async () => {
      webhookRepo.insert.mockResolvedValue({});

      const res = await service.handlePayUWebhook({
        txnid: 'tx_999',
        mihpayid: 'payu_999',
        status: 'success',
        hash: 'validhash',
        amount: '1000.00',
      });

      expect(res).toEqual({ status: 'success' });
      expect(gateway.handlePayUWebhookStatus).toHaveBeenCalledWith(
        'tx_999',
        'success',
        expect.any(Object),
      );
      expect(webhookRepo.update).toHaveBeenCalledWith(
        { event_id: 'payu:payu_999:success' },
        expect.objectContaining({ status: 'processed' }),
      );
    });
  });
});
