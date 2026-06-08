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
    title: 'B2B Transactions',
    content:
      'IndNetGlobal acts as a platform connecting buyers and suppliers. We are not a party to B2B transactions between organizations. Refunds for product purchases, supplier quotes, or purchase orders are governed by the agreements between the transacting parties, not by IndNetGlobal.',
  },
  {
    title: 'How to Request a Refund',
    content:
      'To request a refund, contact our support team at support@indnetglobal.com with your account email, invoice number, and reason for the refund request. We will review your request within 5 business days and respond with a decision.',
  },
  {
    title: 'Refund Timeline',
    content:
      'Approved refunds are processed within 10-14 business days. The refund will be credited to the original payment method. Bank processing times may vary depending on your financial institution.',
  },
  {
    title: 'Exceptions',
    content:
      'Refunds may not be available if: (a) the account has been used in violation of our Terms of Service, (b) the refund request is made after 30 days of the transaction, (c) the service was delivered as described and used by the customer, or (d) promotional or discounted subscriptions with specific no-refund terms.',
  },
];

export default function RefundPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <PublicHeader />
      <section className="border-b border-slate-200 bg-slate-950 py-14 text-white">
        <div className="page-shell">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 border border-white/20 px-3 py-1 text-[0.68rem] font-black uppercase tracking-wider text-white">
              <CreditCard className="h-3.5 w-3.5" />
              Refund Policy
            </span>
            <h1 className="mt-5 text-4xl font-black tracking-tight lg:text-5xl">
              Refund and cancellation terms for platform subscriptions and services.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Last updated: June 8, 2026. This policy explains when and how refunds are issued for IndNetGlobal platform subscriptions and services.
            </p>
          </div>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="border border-slate-200 bg-slate-50 p-5">
                <RefreshCw className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">Refund Eligibility</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Refund eligibility depends on the type of service, timing of the request, and usage of the platform.
                </p>
              </div>
              <div className="border border-slate-200 bg-white p-5">
                <Shield className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">B2B Transaction Responsibility</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  IndNetGlobal facilitates connections but is not a party to transactions between buyers and suppliers.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {sections.map((section) => (
                <article key={section.title} className="border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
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
