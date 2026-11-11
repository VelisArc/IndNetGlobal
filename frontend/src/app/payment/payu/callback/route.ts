import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * PayU Hosted Checkout Browser Callback Handler
 *
 * PayU completes payment by submitting an HTTP POST request to the return URL (surl/furl).
 * Next.js pages only accept GET requests. This route handler receives PayU's POST form data
 * and performs an HTTP 303 (See Other) redirect to the subscriptions page via GET.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData().catch(() => null);
    let status = '';
    let txnid = '';

    if (formData) {
      status = String(formData.get('status') || '').toLowerCase();
      txnid = String(formData.get('txnid') || '');
    }

    const isSuccess = status === 'success';
    const origin = req.nextUrl.origin;
    const redirectUrl = new URL('/workspace/subscriptions', origin);
    redirectUrl.searchParams.set('payment', isSuccess ? 'success' : 'failed');
    redirectUrl.searchParams.set('provider', 'payu');
    if (txnid) redirectUrl.searchParams.set('txnid', txnid);

    return NextResponse.redirect(redirectUrl.toString(), 303);
  } catch {
    const origin = req.nextUrl.origin;
    return NextResponse.redirect(new URL('/workspace/subscriptions?payment=failed&provider=payu', origin).toString(), 303);
  }
}

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  return NextResponse.redirect(new URL('/workspace/subscriptions', origin).toString(), 303);
}

