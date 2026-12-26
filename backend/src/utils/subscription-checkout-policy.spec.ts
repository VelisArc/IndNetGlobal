import { ForbiddenException } from '@nestjs/common';
import { subscriptionPayUCallback, subscriptionPayUOrigin, subscriptionPaymentMethods } from './subscription-checkout-policy';

describe('subscription PayU origin policy', () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = originalEnv; });

  it('allows the India site and pins callbacks there in production', () => {
    process.env.NODE_ENV = 'production';
    expect(subscriptionPayUOrigin('https://indnet.in')).toBe('https://indnet.in');
    expect(subscriptionPayUOrigin('https://www.indnet.in')).toBe('https://indnet.in');
    expect(subscriptionPayUCallback('https://indnetglobal.com/anything')).toBe('https://indnet.in/payment/payu/callback');
    for (const origin of [undefined, 'https://indnetglobal.com', 'https://indnet.in.evil.test', 'http://indnet.in', 'https://indnet.in:444', 'https://indnet.in/path'])
      expect(() => subscriptionPayUOrigin(origin)).toThrow(ForbiddenException);
  });

  it('supports local development without trusting arbitrary callback hosts', () => {
    process.env.NODE_ENV = 'test';
    expect(subscriptionPayUOrigin('http://localhost:3000')).toBe('http://localhost:3000');
    expect(subscriptionPayUCallback('http://localhost:3000')).toBe('http://localhost:3000/payment/payu/callback');
    expect(subscriptionPayUCallback('invalid')).toBe('https://indnet.in/payment/payu/callback');
    expect(() => subscriptionPayUOrigin('https://other.test')).toThrow(ForbiddenException);
  });

  it('does not offer test gateways in production', () => {
    const previous = { ...process.env };
    try {
      Object.assign(process.env, { NODE_ENV: 'production', PAYU_ENV: 'test', PAYU_MERCHANT_KEY: 'key',
        PAYU_MERCHANT_SALT: 'salt', RAZORPAY_KEY_ID: 'rzp_test_example', RAZORPAY_KEY_SECRET: 'secret' });
      expect(subscriptionPaymentMethods()).toEqual({ payu: false, razorpay: false });
      process.env.PAYU_ENV = 'prod';
      process.env.RAZORPAY_KEY_ID = 'rzp_live_example';
      expect(subscriptionPaymentMethods()).toEqual({ payu: true, razorpay: true });
    } finally { process.env = previous; }
  });
});
