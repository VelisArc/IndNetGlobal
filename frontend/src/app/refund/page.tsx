import type { Metadata } from 'next';
import { CreditCard, RefreshCw, Shield } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description:
    'Read IndNetGlobal refund policy for subscription plans, platform fees, and B2B transaction disputes. Learn about eligibility, timelines, and how to request a refund.',
  alternates: {
    canonical: '/refund',
  },
  openGraph: {
    title: 'Refund Policy - IndNetGlobal',
    description: 'IndNetGlobal refund and cancellation policy for subscriptions and platform services.',
    url: '/refund',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Subscription Refunds',
    content:
      'If you cancel a paid subscription plan within 7 days of initial purchase or renewal, you may be eligible for a full refund. After 7 days, refunds are issued on a prorated basis for the unused portion of the billing period, minus any administrative fees.',
  },
  {
    title: 'Platform Service Fees',
    content:
      'Fees paid for platform services such as product inquiries, quote processing, or document verification are non-refundable once the service has been delivered. If a service fails due to a platform error, we will either re-deliver the service or issue a credit to your account.',
  },
  {
    title: 'B2B Marketplace Orders',
    content:
      'Product purchases are settled directly between buyer and seller. Cash-on-delivery payments are returned directly by the seller. For online product payments made to the seller’s UPI id or payment link, the seller returns the money directly and records the refund on the order; IndNetGlobal does not hold or process those funds. The platform closes the order and withdraws any open shipping request once the seller records the refund.',
  },
  {
    title: 'How to Request a Refund',
    content:
      'For subscription refunds, contact our support team at support@indnet.in with your account email, invoice number, and reason for the refund request. We will review your request within 5 business days and respond with a decision. For product orders, raise the request with the seller from My Purchases or through the order chat; the seller is responsible for the product refund.',
  },
  {
    title: 'Refund Timeline',
    content:
      'Approved subscription refunds are processed within 10-14 business days through the original billing gateway (Razorpay, or PayU where configured) and tracked in the reconciled refund ledger to the original payment method. Bank processing times may vary depending on your financial institution. Product refunds settled directly by a seller follow the seller’s own timeline.',
  },
  {
    title: 'Exceptions',
    content:
      'Refunds may not be available if: (a) the account has been used in violation of our Terms of Service, (b) the refund request is made after 30 days of the transaction, (c) the service was delivered as described and used by the customer, or (d) promotional or discounted subscriptions with specific no-refund terms.',
  },
];

export default function RefundPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <CreditCard className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white tracking-tight lg:text-5xl">Refund Policy</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto leading-relaxed">
            Last updated: December 26, 2026. This policy explains subscription refunds processed through Razorpay (and PayU where configured) and product refunds settled directly between buyer and seller.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="content-card p-6 bg-slate-50/50 rounded-2xl">
                <RefreshCw className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Refund Eligibility</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Refund eligibility depends on the type of service, timing of the request, and usage of the platform.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <Shield className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">B2B Transaction Responsibility</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  IndNetGlobal connects buyers and sellers but does not process or hold product payments. Product refunds are settled directly by the seller.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {sections.map((section) => (
                <article key={section.title} className="content-card p-6 bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
                    {section.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {section.content}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
