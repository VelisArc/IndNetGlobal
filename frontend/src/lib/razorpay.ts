export interface RazorpayCheckoutInfo {
  key_id: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
}

export interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Checkout is unavailable'));
      return;
    }
    if ((window as any).Razorpay) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Razorpay Checkout failed to load')),
        { once: true },
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Razorpay Checkout failed to load'));
    document.body.appendChild(script);
  });
}

/**
 * Opens Razorpay Checkout and resolves only after the caller has verified the
 * signature server-side. Dismissal and payment failures reject so callers can
 * keep the order in a payable state.
 */
export async function openRazorpayCheckout(
  checkout: RazorpayCheckoutInfo,
  onSuccess: (response: RazorpayPaymentResponse) => Promise<void>,
): Promise<void> {
  await loadRazorpayScript();
  const RazorpayConstructor = (window as any).Razorpay;
  if (!RazorpayConstructor) {
    throw new Error('Razorpay Checkout failed to load');
  }
  await new Promise<void>((resolve, reject) => {
    const instance = new RazorpayConstructor({
      key: checkout.key_id,
      amount: checkout.amount,
      currency: checkout.currency,
      name: checkout.name,
      description: checkout.description,
      order_id: checkout.order_id,
      prefill: checkout.prefill || {},
      handler: async (response: RazorpayPaymentResponse) => {
        try {
          await onSuccess(response);
          resolve();
        } catch (error) {
          reject(error);
        }
      },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled')),
      },
      theme: { color: '#0f172a' },
    });
    instance.on('payment.failed', (response: any) => {
      reject(
        new Error(
          response?.error?.description || 'Razorpay payment failed',
        ),
      );
    });
    instance.open();
  });
}
