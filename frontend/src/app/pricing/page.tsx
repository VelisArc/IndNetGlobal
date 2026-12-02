import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, Check, CheckCircle, Crown, Shield, Users, Zap } from '@/components/icons/lucide-fallback';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { appConfig } from '@/lib/config';
import {
  getPublicPlans,
  planFeatureLabel,
  planLimitLabel,
  PLAN_LIMIT_LABELS,
} from '@/lib/public-plans';

export const metadata: Metadata = {
  title: 'Pricing - B2B Supplier Network Plans',
  description:
    `Explore ${appConfig.companyName} pricing plans for B2B supplier discovery, procurement workflows, product inquiries, and geo-commerce. Free tier available.`,
  alternates: { canonical: '/pricing' },
  openGraph: {
    title: `${appConfig.companyName} Pricing`,
    description: 'B2B supplier network and procurement OS pricing plans.',
    url: '/pricing',
    type: 'website',
  },
};

export const revalidate = 300;

const planIcons: Record<string, React.ElementType> = {
  free: Users,
  premium: Crown,
  enterprise: Shield,
};

const planDescriptions: Record<string, string> = {
  free: 'For buyers and suppliers starting with supplier discovery.',
  premium: 'For teams running private sourcing, quotes and approvals.',
  enterprise: 'For multi-location operations with governance and API needs.',
};

const planCta: Record<string, string> = {
  free: 'Create free workspace',
  premium: 'Start Premium',
  enterprise: 'Talk to Sales',
};

const FAQS = [
  {
    question: 'Can I use IndNetGlobal without registering a company?',
    answer:
      'Yes. A personal workspace can discover products, buy listed items directly, send product inquiries and message partners. Procurement, inventory, quotes, approvals and the supplier network unlock once you register a company profile.',
  },
  {
    question: 'What is included in the free plan?',
    answer:
      'The free workspace covers supplier and product discovery, a limited number of products and inquiries, messaging and personal buying. The live limits for each plan are listed in the workspace limits table on this page and mirrored in the workspace usage page.',
  },
  {
    question: 'How are product payments handled?',
    answer:
      'Product purchases are arranged directly with the seller, either cash on delivery or through the seller-provided UPI or payment link shown on their profile. IndNetGlobal checkout is used only for subscription billing, never for product payments.',
  },
  {
    question: 'Do you offer API access?',
    answer:
      'Eligible plans can issue scoped workspace API keys from the workspace. A key can only call endpoints covered by its granted scopes, and platform-admin keys are separate from workspace keys. See the API integrations guide for endpoints and authentication.',
  },
  {
    question: 'How does supplier verification work?',
    answer:
      'Suppliers can complete company verification, and verified profiles carry a verification badge with the checks completed. Certification records and trust signals appear on the supplier profile, so buyers can validate capabilities before contracting.',
  },
];

const FAQ_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: faq.answer,
    },
  })),
};

export default async function PricingPage() {
  const plans = await getPublicPlans();
  const limitKeys = Array.from(
    new Set(plans.flatMap((plan) => Object.keys(plan.limits || {}))),
  );

  return (
    <div className="min-h-screen bg-surface-muted">
      <PublicHeader />
      <section className="hero-panel text-white">
        <div className="page-shell py-12 text-center">
          <span className="inline-flex items-center gap-2 border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/90">
            <SparkleIcon /> Plans built for real sourcing teams
          </span>
          <h1 className="text-4xl lg:text-5xl font-bold mt-5">
            Transparent B2B workspace pricing
          </h1>
          <p className="text-white/80 text-base max-w-2xl mx-auto mt-4">
            Start free, then unlock unlimited inquiries, quote comparison,
            approvals, analytics and company verification. Prices are billed
            monthly; annual billing covers ten months.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell grid lg:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const Icon = planIcons[plan.id] || Zap;
            const contactOnly = plan.contact_only === true;
            const popular = plan.id === 'premium';
            const href = contactOnly
              ? '/contact'
              : plan.id === 'premium'
                ? '/register?plan=premium'
                : '/register';
            return (
              <article
                key={plan.id}
                className={`relative h-full border p-6 ${
                  popular
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                {popular && (
                  <span className="absolute right-4 top-4 border border-white/20 bg-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                    Most popular
                  </span>
                )}
                <div
                  className={`flex h-11 w-11 items-center justify-center border ${
                    popular
                      ? 'border-white/20 bg-white/10'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${popular ? 'text-white' : 'text-slate-700'}`}
                  />
                </div>
                <h2 className="mt-5 text-xl font-bold">{plan.name}</h2>
                <p
                  className={`mt-1 text-sm ${popular ? 'text-white/70' : 'text-slate-500'}`}
                >
                  {planDescriptions[plan.id] || 'B2B workspace plan'}
                </p>
                <p className="mt-5 text-3xl font-bold">
                  {contactOnly
                    ? 'Custom'
                    : plan.price > 0
                      ? `${plan.currency} ${plan.price.toLocaleString('en-IN')}`
                      : `${plan.currency} 0`}
                  <span
                    className={`text-xs font-medium ${popular ? 'text-white/60' : 'text-slate-500'}`}
                  >
                    {contactOnly ? ' negotiated' : ' / month'}
                  </span>
                </p>
                <Link
                  href={href}
                  className={`mt-6 inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-colors ${
                    popular
                      ? 'bg-white text-slate-900 hover:bg-slate-100'
                      : contactOnly
                        ? 'border border-slate-300 bg-white text-slate-900 hover:border-slate-900'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {planCta[plan.id] || 'Get started'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <ul className="mt-6 space-y-3 border-t border-current/10 pt-5">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className={`flex gap-2 text-sm ${popular ? 'text-white/85' : 'text-slate-600'}`}
                    >
                      <CheckCircle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${popular ? 'text-emerald-300' : 'text-emerald-600'}`}
                      />
                      {planFeatureLabel(feature)}
                    </li>
                  ))}
                </ul>
                <Link
                  href={contactOnly ? '/contact' : '/register'}
                  className={`mt-6 inline-flex items-center gap-1 text-xs font-semibold ${popular ? 'text-white/80 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {contactOnly ? 'Talk to our team' : 'Start with the free workspace'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      <section className="bg-white py-10" aria-labelledby="plan-limits">
        <div className="page-shell">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Compare plans
              </p>
              <h2 id="plan-limits" className="mt-1 text-2xl font-bold text-slate-900">
                Workspace limits at a glance
              </h2>
            </div>
            <p className="text-sm text-slate-500">
              Limits apply live; the workspace usage page mirrors them.
            </p>
          </div>
          <div className="mt-6 overflow-x-auto border border-slate-200">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Capability</th>
                  {plans.map((plan) => (
                    <th key={plan.id} className="px-4 py-3 text-right font-bold">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {limitKeys.map((key) => (
                  <tr key={key}>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {PLAN_LIMIT_LABELS[key] || key}
                    </td>
                    {plans.map((plan) => (
                      <td
                        key={plan.id}
                        className="px-4 py-3 text-right font-semibold text-slate-900"
                      >
                        {planLimitLabel(key, plan.limits?.[key] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    Self-serve checkout
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className="px-4 py-3 text-right font-semibold text-slate-900"
                    >
                      {plan.contact_only
                        ? 'Contact sales'
                        : plan.price > 0
                          ? 'Razorpay'
                          : 'Included'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="bg-surface-muted py-10" aria-labelledby="pricing-faq">
        <div className="page-shell max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Answers
          </p>
          <h2 id="pricing-faq" className="mt-1 text-2xl font-bold text-slate-900">
            Frequently asked questions
          </h2>
          <dl className="mt-6 divide-y divide-slate-200 border-y border-slate-200 bg-white px-5">
            {FAQS.map((faq) => (
              <div key={faq.question} className="py-4">
                <dt className="text-sm font-bold text-slate-900">{faq.question}</dt>
                <dd className="mt-1 text-sm leading-6 text-slate-600">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(FAQ_SCHEMA).replace(/</g, '\\u003c'),
          }}
        />
      </section>

      <section className="py-8">
        <div className="page-shell">
          <div className="flex flex-col justify-between gap-4 border border-slate-200 bg-white p-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Need help choosing?
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Tell us your team size, supplier volume and procurement workflow.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {appConfig.supportEmail} | {appConfig.supportPhone}
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center gap-2 bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Contact team <Zap className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}

function SparkleIcon() {
  return <Check className="h-4 w-4 text-emerald-300" />;
}
