import { Building2, Globe, Shield, Target, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'About IndNetGlobal - India\'s Trusted B2B Supplier Network',
  description:
    'Learn about IndNetGlobal, India\'s trusted B2B platform connecting verified suppliers with buyers for procurement, product inquiries, and supply chain management.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About IndNetGlobal',
    description: 'India\'s trusted B2B supplier network and procurement operating system.',
    url: '/about',
    type: 'website',
  },
};

const stats = [
  { value: '50,000+', label: 'Verified Suppliers' },
  { value: '2,00,000+', label: 'Products Listed' },
  { value: '10,000+', label: 'Daily Inquiries' },
  { value: '100+', label: 'Countries Served' },
  { value: '5,000+', label: 'Monthly sourcing requests' },
  { value: '98%', label: 'Client Satisfaction' },
];

const values = [
  { icon: Shield, title: 'Trust & Transparency', desc: 'Every supplier profile is supported by document and business verification signals.' },
  { icon: Users, title: 'Direct Connection', desc: 'Buyers and suppliers communicate directly without commission-heavy transaction layers.' },
  { icon: Globe, title: 'Global Reach', desc: 'Indian businesses can discover partners across domestic and global supply networks.' },
  { icon: Target, title: 'Operational Focus', desc: 'Marketplace discovery connects into private BOM, quote, approval, and order workflows.' },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-surface-muted">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="w-12 h-12 bg-white/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-3">About IndNetGlobal</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto">
            India&apos;s B2B ecosystem for verified supplier discovery, direct inquiries, private procurement workflows, and global trade readiness.
          </p>
        </div>
      </section>
      <section className="bg-white border-b border-border">
        <div className="page-shell py-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {stats.map((s) => (
              <div key={s.label} className="content-card p-4 text-center">
                <div className="text-xl font-bold text-primary-600">{s.value}</div>
                <div className="text-xs text-text-muted mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section-compact">
        <div className="page-shell">
          <div className="max-w-3xl mx-auto text-center mb-8">
            <p className="text-sm font-semibold text-primary-700 mb-2">Mission</p>
            <h2 className="text-3xl font-bold text-text mb-3">Make B2B sourcing more trustworthy and easier to operate</h2>
            <p className="text-sm text-text-muted leading-relaxed">
              We help businesses find the right partners, keep supplier conversations organized, and move sourcing into structured procurement without exposing private operational data.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4 max-w-4xl mx-auto">
            {values.map((v) => (
              <div key={v.title} className="content-card flex gap-3 p-4">
                <div className="w-10 h-10 bg-primary-50 rounded-md flex items-center justify-center shrink-0">
                  <v.icon className="w-5 h-5 text-primary-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-text mb-1">{v.title}</h3>
                  <p className="text-sm text-text-muted">{v.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
