import * as crypto from 'crypto';
import { PaymentGatewayService } from './payment-gateway.service';

describe('PaymentGatewayService PayU webhook hardening', () => {
  let service: PaymentGatewayService;
  let repo: any;
  let audit: any;
  let qb: any;

  const makeOrder = (over: Record<string, any> = {}) => ({
    id: 'pk_1',
    order_id: 'tx_1',
    organization_id: 'org_1',
    provider: 'payu',
    amount: 1000,
    currency: 'INR',
    status: 'created',
    metadata: {} as Record<string, any>,
    ...over,
  });

  beforeEach(() => {
    qb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    repo = {
      findOne: jest.fn(),
      save: jest.fn(async (o: any) => o),
      createQueryBuilder: jest.fn(() => qb),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    audit = { log: jest.fn() };
    service = new PaymentGatewayService(repo, audit);
  });

  it('does not downgrade a captured order on a late failure event', async () => {
    repo.findOne.mockResolvedValue(makeOrder({ status: 'captured' }));
    await service.handlePayUWebhookStatus('tx_1', 'failure', {});
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('never resurrects a refunded order', async () => {
    repo.findOne.mockResolvedValue(makeOrder({ status: 'refunded' }));
    await service.handlePayUWebhookStatus('tx_1', 'success', {
      amount: '1000.00',
    });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('ignores events scoped to a different organization', async () => {
    repo.findOne.mockResolvedValue(makeOrder());
    await service.handlePayUWebhookStatus(
      'tx_1',
      'success',
      { amount: '1000.00' },
      'org_other',
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it.each(['500.00', '999.99', '1000.001'])('does not capture a mismatched amount %s', async (amount) => {
    const order = makeOrder();
    repo.findOne.mockResolvedValue(order);
    await service.handlePayUWebhookStatus('tx_1', 'success', {
      amount,
      mihpayid: 'm_1',
    });
    expect(order.status).toBe('created');
    expect(order.metadata.payu_amount_mismatch.expected).toBe(1000);
  });

  it('ignores orders belonging to a different provider', async () => {
    const order = makeOrder({ provider: 'razorpay' });
    repo.findOne.mockResolvedValue(order);
    await service.handlePayUWebhookStatus('tx_1', 'success', { amount: '1000.00' });
    expect(order.status).toBe('created');
    expect(qb.execute).not.toHaveBeenCalled();
  });

  it('captures a matching success and records the payment id', async () => {
    const order = makeOrder();
    repo.findOne.mockResolvedValue(order);
    await service.handlePayUWebhookStatus('tx_1', 'success', {
      amount: '1000.00',
      mihpayid: 'm_1',
    });
    expect(order.status).toBe('captured');
    expect(order.metadata.captured_payment_id).toBe('m_1');
    expect(qb.set).toHaveBeenCalledWith({ status: 'captured', metadata: order.metadata });
    expect(qb.execute).toHaveBeenCalled();
  });

  it('verifies the documented PayU reverse hash and rejects tampering', () => {
    const salt = 'TEST_SALT';
    const payload = {
      status: 'success',
      email: 'buyer@example.com',
      firstname: 'Buyer',
      productinfo: 'IndNet_premium_Plan',
      amount: '1000.00',
      txnid: 'tx_1',
      key: 'TEST_KEY',
      udf1: 'org_1',
      udf2: '',
      udf3: 'premium',
      udf4: '',
      udf5: '',
    };
    // Documented sequence:
    // salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
    const sequence = [
      salt,
      payload.status,
      '',
      '',
      '',
      '',
      '',
      payload.udf5,
      payload.udf4,
      payload.udf3,
      payload.udf2,
      payload.udf1,
      payload.email,
      payload.firstname,
      payload.productinfo,
      payload.amount,
      payload.txnid,
      payload.key,
    ].join('|');
    const hash = crypto.createHash('sha512').update(sequence).digest('hex');

    expect(service.verifyPayUWebhookHash(payload, hash, salt)).toBe(true);
    expect(
      service.verifyPayUWebhookHash({ ...payload, amount: '1.00' }, hash, salt),
    ).toBe(false);
    expect(service.verifyPayUWebhookHash(payload, 'deadbeef', salt)).toBe(
      false,
    );
  });

  it('refuses to cancel an order that a concurrent capture already claimed', async () => {
    repo.findOne.mockResolvedValue(makeOrder({ status: 'created' }));
    qb.execute.mockResolvedValue({ affected: 0 });
    await expect(
      service.cancelOrder('org_1', 'tx_1', 'changed mind'),
    ).rejects.toThrow('already being processed');
    expect(repo.save).not.toHaveBeenCalled();
  });
});
