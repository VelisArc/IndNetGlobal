import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, CheckCircle, Crown, Shield, Sparkles, Users, Zap } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { Card } from '@/components/ui/card';
import { appConfig } from '@/lib/config';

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

const plans = [
  {
    name: 'Free',
    price: 'Rs 0',
    desc: 'For buyers and suppliers starting with discovery.',
    icon: Users,
    features: ['Public profile access', 'Basic supplier search', 'Direct inquiries', 'Starter workspace'],
  },
  {
    name: 'Premium',
    price: 'Rs 2,999',
    desc: 'For teams running private sourcing workflows.',
    icon: Crown,
    popular: true,
    features: ['BOM and inquiry workspace', 'Quote comparison', 'Approvals and documents', 'Analytics dashboard', 'Priority supplier signals'],
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    desc: 'For multi-location procurement operations.',
    icon: Shield,
    features: ['Advanced permissions', 'Audit and compliance', 'AI assistant workflows', 'Geo commerce expansion', 'Dedicated onboarding'],
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-surface-muted">
      <PublicHeader />
      <section className="hero-panel text-white">
        <div className="page-shell py-12 text-center">
          <span className="inline-flex items-center gap-2  border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white/90">
            <Sparkles className="w-4 h-4 text-green-300" /> Transparent plans
          </span>
          <h1 className="text-4xl lg:text-5xl font-bold mt-5">Premium B2B workspace pricing</h1>
          <p className="text-white/80 text-base max-w-2xl mx-auto mt-4">
            Start free, then upgrade when your team needs BOM workflows, product inquiries, analytics, AI assistance and private supplier operations.
          </p>
        </div>
      </section>
      <section className="section-compact">
        <div className="page-shell grid lg:grid-cols-3 gap-4">
          {plans.map((plan) => (
            <Card key={plan.name} variant={plan.popular ? 'dark' : 'premium'} className={`relative h-full ${plan.popular ? 'p-5' : 'p-5'}`}>
              {plan.popular && (
                <span className="absolute right-4 top-4 text-xs font-semibold text-white bg-white/15 border border-white/15 px-2 py-1 ">Most Popular</span>
              )}
              <div className={`w-11 h-11 rounded-md flex items-center justify-center mb-4 ${plan.popular ? 'bg-white/15' : 'bg-primary-50'}`}>
                <plan.icon className={`w-5 h-5 ${plan.popular ? 'text-white' : 'text-primary-600'}`} />
              </div>
              <h2 className={`text-xl font-bold ${plan.popular ? 'text-white' : 'text-text'}`}>{plan.name}</h2>
              <p className={`text-sm mt-1 ${plan.popular ? 'text-white/70' : 'text-text-muted'}`}>{plan.desc}</p>
              <p className={`text-3xl font-bold mt-5 ${plan.popular ? 'text-white' : 'text-text'}`}>{plan.price}</p>
              <p className={`text-xs mt-1 ${plan.popular ? 'text-white/55' : 'text-text-light'}`}>per workspace / month where applicable</p>
              <div className="space-y-3 mt-5">
                {plan.features.map((feature) => (
                  <div key={feature} className={`flex gap-2 text-sm ${plan.popular ? 'text-white/86' : 'text-text-muted'}`}>
                    <CheckCircle className={`w-4 h-4 shrink-0 ${plan.popular ? 'text-green-300' : 'text-success-600'}`} />
                    {feature}
                  </div>
                ))}
              </div>
              <Link
                href={plan.name === 'Enterprise' ? '/contact' : plan.name === 'Premium' ? '/register?plan=premium' : '/register'}
                className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                  plan.popular ? 'bg-white text-primary-700 hover:bg-primary-50' : 'bg-primary-600 text-white hover:bg-primary-700'
                }`}
              >
                {plan.name === 'Enterprise' ? 'Talk to Sales' : 'Start Now'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Card>
          ))}
        </div>
      </section>
      <section className="bg-white py-8">
        <div className="page-shell">
          <Card variant="premium" className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-xl font-bold text-text">Need help choosing?</h2>
              <p className="text-sm text-text-muted mt-1">Tell us your team size, supplier volume and workflow needs.</p>
              <p className="text-xs text-text-light mt-1">Contact: {appConfig.supportEmail} | {appConfig.supportPhone}</p>
            </div>
            <Link href="/contact" className="inline-flex items-center justify-center gap-2 bg-primary-600 text-white px-5 py-2.5 rounded-md font-semibold hover:bg-primary-700">
              Contact Team <Zap className="w-4 h-4" />
            </Link>
          </Card>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
