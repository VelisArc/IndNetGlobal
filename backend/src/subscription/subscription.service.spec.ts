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
      findOneBy: jest.fn().mockResolvedValue({ status: 'processed' }),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({}),
    };
    subRepo = { findOne: jest.fn().mockResolvedValue(null), manager: { connection: { options: { type: 'better-sqlite3' } } } };
    auditService = { log: jest.fn() };
    gateway = { verifyWebhookSignature: jest.fn().mockResolvedValue(true), handleVerifiedRazorpayRefund: jest.fn() };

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
      { id: expect.any(String), status: 'processing' },
      expect.objectContaining({ status: 'processed' }),
    );
  });

  it('routes refund notifications only after signature verification', async () => {
    const refund = JSON.stringify({ event: 'refund.processed' });
    gateway.verifyWebhookSignature.mockResolvedValueOnce(false);
    await expect(service.handleRazorpayWebhook(refund, 'bad')).rejects.toThrow();
    expect(gateway.handleVerifiedRazorpayRefund).not.toHaveBeenCalled();
    await expect(service.handleRazorpayWebhook(refund, 'sig')).resolves.toEqual({ received: true });
    expect(gateway.handleVerifiedRazorpayRefund).toHaveBeenCalledWith({ event: 'refund.processed' });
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

    expect(webhookRepo.delete).toHaveBeenCalledWith({ id: expect.any(String), status: 'processing' });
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

      expect(res).toEqual({
        status: 'success',
        message: 'Event already processed',
      });
      expect(webhookRepo.insert).toHaveBeenCalled();
      expect(webhookRepo.update).not.toHaveBeenCalled();
    });

    it('rejects a successful PayU event without a subscription workspace', async () => {
      webhookRepo.insert.mockResolvedValue({});

      const res = await service.handlePayUWebhook({
        txnid: 'tx_999',
        mihpayid: 'payu_999',
        status: 'success',
        hash: 'validhash',
        amount: '1000.00',
      });

      expect(res).toEqual({ status: 'rejected', message: 'PayU subscription workspace is missing' });
      expect(gateway.handlePayUWebhookStatus).toHaveBeenCalledWith(
        'tx_999',
        'success',
        expect.any(Object),
        undefined,
      );
      expect(webhookRepo.update).toHaveBeenCalledWith(
        { id: expect.any(String), status: 'processing' },
        expect.objectContaining({ status: 'rejected' }),
      );
    });

    it.each(['10.00', '2998.99'])('rejects a signed amount %s below the quoted price', async (amount) => {
      subRepo.findOne.mockResolvedValue({
        id: 'sub-1',
        organization_id: 'org-1',
        plan: 'free',
        status: 'active',
        billing: {
          plan_id: 'free',
          amount: 0,
          currency: 'INR',
          interval: 'monthly',
          next_billing_date: '',
          pending_payment: {
            provider: 'payu',
            order_id: 'tx_amount',
            amount: 2999,
            amount_subunits: 299900,
            currency: 'INR',
            plan_id: 'premium',
            interval: 'monthly',
            status: 'created',
          },
        },
      });
      subRepo.save = jest.fn().mockImplementation(async (value: any) => value);
      const activate = jest
        .spyOn(service as any, 'activatePaidSubscription')
        .mockResolvedValue(undefined);

      const res = await service.handlePayUWebhook({
        txnid: 'tx_amount',
        mihpayid: 'payu_amount',
        udf1: 'org-1',
        status: 'success',
        hash: 'validhash',
        amount,
      });

      expect(res).toEqual({
        status: 'rejected',
        message: 'PayU amount does not match the pending payment',
      });
      expect(activate).not.toHaveBeenCalled();
      expect(webhookRepo.update).toHaveBeenCalledWith(
        { id: expect.any(String), status: 'processing' },
        expect.objectContaining({ status: 'rejected' }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'subscription.payu_webhook_amount_mismatch',
        }),
      );
    });

    it('does not report success for a payment without a matching pending checkout', async () => {
      subRepo.findOne.mockResolvedValue({ id: 'sub-3', organization_id: 'org-3', plan: 'free',
        status: 'active', billing: { pending_payment: { provider: 'razorpay', order_id: 'other' } } });
      const activate = jest.spyOn(service as any, 'activatePaidSubscription').mockResolvedValue(undefined);
      const result = await service.verifyPayUBrowserResponse({ txnid: 'tx_unmatched', mihpayid: 'payu_unmatched',
        udf1: 'org-3', status: 'success', hash: 'validhash', amount: '2999.00' });
      expect(result).toEqual(expect.objectContaining({ verified: false, status: 'failed' }));
      expect(activate).not.toHaveBeenCalled();
      expect(webhookRepo.update).toHaveBeenCalledWith(
        { id: expect.any(String), status: 'processing' }, expect.objectContaining({ status: 'rejected' }));
    });

    it('activates the quoted plan when the signed amount matches', async () => {
      subRepo.findOne.mockResolvedValue({
        id: 'sub-2',
        organization_id: 'org-2',
        plan: 'free',
        status: 'active',
        billing: {
          plan_id: 'free',
          amount: 0,
          currency: 'INR',
          interval: 'monthly',
          next_billing_date: '',
          pending_payment: {
            provider: 'payu',
            order_id: 'tx_ok',
            amount: 2999,
            amount_subunits: 299900,
            currency: 'INR',
            plan_id: 'premium',
            interval: 'monthly',
            status: 'created',
          },
        },
      });
      subRepo.save = jest.fn().mockImplementation(async (value: any) => value);
      const activate = jest
        .spyOn(service as any, 'activatePaidSubscription')
        .mockResolvedValue(undefined);

      const res = await service.handlePayUWebhook({
        txnid: 'tx_ok',
        mihpayid: 'payu_ok',
        udf1: 'org-2',
        status: 'success',
        hash: 'validhash',
        amount: '2999.00',
      });

      expect(res).toEqual({ status: 'success' });
      expect(activate).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({ id: 'premium' }),
        expect.objectContaining({ amount: 2999, amount_subunits: 299900 }),
      );
      expect(webhookRepo.update).toHaveBeenCalledWith(
        { id: expect.any(String), status: 'processing' },
        expect.objectContaining({ status: 'processed' }),
      );
    });

    it('reuses a live pending PayU checkout instead of superseding it', async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      subRepo.findOne.mockResolvedValue({
        id: 'sub_3',
        organization_id: 'org_3',
        plan: 'free',
        status: 'active',
        end_date: null,
        features: [],
        limits: {},
        billing: {
          plan_id: 'free',
          amount: 0,
          currency: 'INR',
          interval: 'monthly',
          next_billing_date: '',
          pending_payment: {
            provider: 'payu',
            order_id: 'tx_live',
            amount: 2999,
            amount_subunits: 299900,
            currency: 'INR',
            plan_id: 'premium',
            interval: 'monthly',
            status: 'created',
            expires_at: future,
          },
        },
      });
      subRepo.save = jest.fn().mockImplementation(async (value: any) => value);
      gateway.createOrder = jest.fn();
      gateway.getOrderForCheckout = jest.fn().mockResolvedValue({
        order_id: 'tx_live',
        amount: 2999,
        status: 'created',
        metadata: {
          hash: 'signed-hash',
          key: 'merchant-key',
          action_url: 'https://secure.payu.in/_payment',
          productinfo: 'IndNet_premium_Plan',
          firstname: 'Buyer',
          email: 'buyer@example.com',
          phone: '9999999999',
          surl: 'https://indnet.in/payment/payu/callback',
          furl: 'https://indnet.in/payment/payu/callback',
          udf1: 'org_3',
        },
      });

      const res = await service.createPayUCheckout('org_3', 'user_3', {
        plan_id: 'premium',
        interval: 'monthly',
      });

      expect(res.reused).toBe(true);
      expect(res.order_id).toBe('tx_live');
      expect(res.params.hash).toBe('signed-hash');
      expect(res.params.txnid).toBe('tx_live');
      expect(gateway.createOrder).not.toHaveBeenCalled();
    });

    it('refuses a second checkout while a different plan PayU order is live', async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      subRepo.findOne.mockResolvedValue({
        id: 'sub_4',
        organization_id: 'org_4',
        plan: 'free',
        status: 'active',
        end_date: null,
        features: [],
        limits: {},
        billing: {
          plan_id: 'free',
          amount: 0,
          currency: 'INR',
          interval: 'monthly',
          next_billing_date: '',
          pending_payment: {
            provider: 'payu',
            order_id: 'tx_live',
            amount: 2999,
            amount_subunits: 299900,
            currency: 'INR',
            plan_id: 'premium',
            interval: 'monthly',
            status: 'created',
            expires_at: future,
          },
        },
      });
      subRepo.save = jest.fn().mockImplementation(async (value: any) => value);
      gateway.createOrder = jest.fn();
      gateway.getOrderForCheckout = jest.fn().mockResolvedValue({
        order_id: 'tx_live',
        amount: 24999,
        status: 'created',
        metadata: { hash: 'signed-hash' },
      });

      await expect(
        service.createPayUCheckout('org_4', 'user_4', {
          plan_id: 'premium',
          interval: 'yearly',
        }),
      ).rejects.toThrow('Another plan checkout is still pending');
      expect(gateway.createOrder).not.toHaveBeenCalled();
    });
  });
});

describe('SubscriptionService plan CRUD', () => {
  let service: SubscriptionService;
  let planRepo: any;

  beforeEach(() => {
    planRepo = {
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => x),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    service = new SubscriptionService(
      {} as any,
      planRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
      {} as any,
    );
  });

  it('honours is_active=false when creating a plan (regression)', async () => {
    const plan = await service.createPlan({
      id: 'custom-deactivated',
      name: 'Custom Deactivated',
      price: 1999,
      features: [],
      limits: {},
      is_active: false,
    });
    expect(plan.is_active).toBe(false);
    expect(planRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'custom-deactivated', is_active: false }),
    );
    // A deactivated custom plan must not be selectable for checkout.
    expect(() =>
      (service as any).getActivePlan('custom-deactivated'),
    ).toThrow();
  });

  it('defaults a new plan to active when is_active is omitted', async () => {
    const plan = await service.createPlan({
      name: 'Custom Active',
      price: 999,
      features: [],
      limits: {},
    });
    expect(plan.is_active).toBe(true);
  });

  it('rejects a non-array features payload on create', async () => {
    await expect(
      service.createPlan({
        name: 'Bad',
        price: 100,
        features: 'nope' as any,
        limits: {},
      }),
    ).rejects.toThrow('features must be an array');
  });

  it('rejects an invalid interval on create', async () => {
    await expect(
      service.createPlan({
        name: 'Bad',
        price: 100,
        interval: 'weekly' as any,
        features: [],
        limits: {},
      }),
    ).rejects.toThrow('interval must be either monthly or yearly');
  });
});

describe('SubscriptionService PayU browser verification', () => {
  let service: SubscriptionService;
  let webhookRepo: any;
  let gateway: any;
  let subRepo: any;

  beforeEach(() => {
    process.env.PAYU_MERCHANT_SALT = 'test-salt';
    webhookRepo = {
      insert: jest.fn().mockResolvedValue({}),
      findOneBy: jest.fn().mockResolvedValue({ status: 'processed' }),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({}),
    };
    gateway = {
      verifyPayUWebhookHash: jest.fn().mockReturnValue(true),
      handlePayUWebhookStatus: jest.fn().mockResolvedValue(undefined),
    };
    subRepo = { findOne: jest.fn().mockResolvedValue(null), manager: { connection: { options: { type: 'better-sqlite3' } } } };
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
      { log: jest.fn() } as any,
      gateway,
      {} as any,
    );
  });

  it('reports unverified when the signature is missing', async () => {
    const res = await service.verifyPayUBrowserResponse({
      txnid: 'tx_1',
      status: 'success',
    });
    expect(res.verified).toBe(false);
    expect(gateway.handlePayUWebhookStatus).not.toHaveBeenCalled();
  });

  it('reports unverified when the hash is invalid', async () => {
    gateway.verifyPayUWebhookHash.mockReturnValue(false);
    const res = await service.verifyPayUBrowserResponse({
      txnid: 'tx_2',
      mihpayid: 'payu_2',
      status: 'success',
      hash: 'forged',
    });
    expect(res.verified).toBe(false);
    expect(res.status).toBe('failed');
    expect(gateway.handlePayUWebhookStatus).not.toHaveBeenCalled();
  });

  it('verifies a signed success response and activates idempotently', async () => {
    subRepo.findOne.mockResolvedValue({ plan: 'free', billing: { pending_payment: {
      provider: 'payu', order_id: 'tx_3', plan_id: 'premium', interval: 'monthly',
      amount: 2999, amount_subunits: 299900,
    } } });
    jest.spyOn(service as any, 'activatePaidSubscription').mockResolvedValue(undefined);
    const res = await service.verifyPayUBrowserResponse({
      txnid: 'tx_3',
      mihpayid: 'payu_3',
      udf1: 'org-3',
      status: 'success',
      hash: 'validhash',
      amount: '2999.00',
    });
    expect(res.verified).toBe(true);
    expect(res.status).toBe('success');
    expect(gateway.handlePayUWebhookStatus).toHaveBeenCalledWith(
      'tx_3',
      'success',
      expect.any(Object),
      'org-3',
    );
  });

  it('treats a duplicate signed response as already verified', async () => {
    webhookRepo.insert.mockRejectedValue({ code: '23505' });
    const res = await service.verifyPayUBrowserResponse({
      txnid: 'tx_4',
      mihpayid: 'payu_4',
      status: 'success',
      hash: 'validhash',
    });
    expect(res.verified).toBe(true);
    expect(res.status).toBe('success');
  });
});
