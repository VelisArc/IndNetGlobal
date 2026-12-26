import { NextRequest, NextResponse } from 'next/server';
import { subscriptionReturnOrigin } from '@/lib/subscription-payment-policy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Resolve the backend API base (…/api/v1) from the deployment configuration.
 * Mirrors the normalization in `src/lib/api.ts` so the server-side callback
 * reaches the same backend the browser uses.
 */
function backendApiBase(): string {
  const fallback =
    process.env.NODE_ENV === 'production'
      ? 'https://api.indnet.in/api/v1'
      : 'http://localhost:3001/api/v1';
  const raw = (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    fallback
  )
    .trim()
    .replace(/\/+$/, '');
  if (/\/api\/v\d+$/i.test(raw)) return raw;
  if (/\/api$/i.test(raw)) return `${raw}/v1`;
  return `${raw}/api/v1`;
}

/**
 * PayU Hosted Checkout Browser Callback Handler
 *
 * PayU completes payment by submitting an HTTP POST request to the return URL
 * (surl/furl). Next.js pages only accept GET requests, so this route handler
 * receives PayU's POST form data.
 *
 * A browser callback must never see the merchant salt, so it cannot verify the
 * PayU hash itself. Instead it forwards the signed payload to the backend
 * (`POST /payment/payu/verify`) server-to-server. The backend verifies the
 * hash, applies the amount guard and activates the plan idempotently — this is
 * what makes activation work even when no separate PayU webhook is configured.
 * The handler then performs an HTTP 303 (See Other) redirect to the
 * subscriptions page via GET, reflecting the verified result.
 */
export async function POST(req: NextRequest) {
  const origin = subscriptionReturnOrigin(req.nextUrl.origin, process.env.NODE_ENV === 'production');
  let status = '';
  let txnid = '';
  const fields: Record<string, string> = {};

  try {
    const formData = await req.formData().catch(() => null);
    if (formData) {
      for (const [key, value] of formData.entries()) {
        if (typeof value === 'string') fields[key] = value;
      }
      status = String(fields.status || '').toLowerCase();
      txnid = String(fields.txnid || '');
    }
  } catch {
    // Fall through to a failed redirect below.
  }

  // Ask the backend to verify the signed response and activate the plan.
  let paymentState: 'success' | 'processing' | 'failed' = 'failed';
  if (status === 'success') {
    paymentState = 'processing';
    try {
      const res = await fetch(`${backendApiBase()}/payment/payu/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(fields),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const result = (await res.json().catch(() => null)) as {
          status?: string;
          verified?: boolean;
        } | null;
        if (result?.verified && result?.status === 'success') {
          paymentState = 'success';
        } else if (result?.verified === false || result?.status === 'failed') {
          paymentState = 'failed';
        }
      } else if (res.status >= 400 && res.status < 500) {
        paymentState = 'failed';
      }
    } catch {
      // Backend unreachable: leave as "processing" so a configured webhook can
      // still activate the plan; the subscriptions page re-checks the state.
    }
  } else if (status) {
    paymentState = 'failed';
  }

  const redirectUrl = new URL('/workspace/subscriptions', origin);
  redirectUrl.searchParams.set('payment', paymentState);
  redirectUrl.searchParams.set('provider', 'payu');
  if (txnid) redirectUrl.searchParams.set('txnid', txnid.slice(0, 100));
  return NextResponse.redirect(redirectUrl.toString(), 303);
}

export async function GET(req: NextRequest) {
  const origin = subscriptionReturnOrigin(req.nextUrl.origin, process.env.NODE_ENV === 'production');
  return NextResponse.redirect(
    new URL('/workspace/subscriptions', origin).toString(),
    303,
  );
}
