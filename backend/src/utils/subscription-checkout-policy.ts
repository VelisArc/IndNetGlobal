import { ForbiddenException } from '@nestjs/common';

export const PAYU_SUBSCRIPTION_ORIGIN = 'https://indnet.in';

export function subscriptionPaymentMethods() {
  const production = process.env.NODE_ENV === 'production';
  const payuEnvironment = (process.env.PAYU_ENV || (production ? 'prod' : 'test')).toLowerCase();
  return {
    payu: Boolean(process.env.PAYU_MERCHANT_KEY && process.env.PAYU_MERCHANT_SALT &&
      ['prod', 'test'].includes(payuEnvironment) && (!production || payuEnvironment === 'prod')),
    razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET &&
      (!production || !process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_'))),
  };
}

/** PayU subscription returns are supported on the India site only. */
export function subscriptionPayUOrigin(origin?: string): string {
  let url: URL;
  try {
    url = new URL(origin || '');
  } catch {
    throw new ForbiddenException('Open PayU checkout on https://indnet.in');
  }
  if (url.origin !== origin || url.username || url.password)
    throw new ForbiddenException('Invalid checkout origin');
  if (url.protocol === 'https:' && ['indnet.in', 'www.indnet.in'].includes(url.hostname) && !url.port)
    return PAYU_SUBSCRIPTION_ORIGIN;
  if (process.env.NODE_ENV !== 'production' && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname)) return url.origin;
  throw new ForbiddenException('Use Razorpay here or switch to https://indnet.in for PayU');
}

export function subscriptionPayUCallback(origin?: string): string {
  let base = PAYU_SUBSCRIPTION_ORIGIN;
  if (process.env.NODE_ENV !== 'production' && origin) {
    try { base = subscriptionPayUOrigin(new URL(origin).origin); } catch { /* use canonical site */ }
  }
  return `${base}/payment/payu/callback`;
}
