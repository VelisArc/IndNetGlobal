import type { Metadata } from 'next';
import { Globe, Package, Shield, Truck } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Shipping Policy',
  description:
    'Learn about IndNetGlobal shipping and delivery policies for B2B transactions, logistics coordination, and platform-facilitated supplier shipments.',
  alternates: {
    canonical: '/shipping',
  },
  openGraph: {
    title: 'Shipping Policy - IndNetGlobal',
    description: 'B2B shipping and delivery policies for platform-facilitated transactions.',
    url: '/shipping',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Platform Role',
    content:
      'IndNetGlobal is a B2B platform that connects buyers with verified suppliers. We facilitate product discovery, inquiries, quotes, and purchase order workflows. Physical shipping and logistics are handled directly between the buyer and supplier according to their agreed terms.',
  },
  {
    title: 'Shipping Terms',
    content:
      'All shipping terms (Incoterms, freight mode, insurance, customs clearance) are negotiated between the buyer and supplier during the quote and purchase order process. IndNetGlobal does not set or enforce shipping terms for transactions.',
  },
  {
    title: 'Delivery Coordination',
    content:
      'Once a purchase order is confirmed, the supplier is responsible for fulfilling the order according to the agreed delivery schedule. Tracking and delivery updates are communicated through the platform messaging system or directly by the supplier.',
  },
  {
    title: 'International Shipments',
    content:
      'For international B2B transactions, buyers and suppliers are responsible for compliance with export/import regulations, customs documentation, duties, and taxes. IndNetGlobal provides tools for geo-commerce discovery but does not handle customs or trade compliance.',
  },
  {
    title: 'Dispute Resolution',
    content:
      'Shipping disputes (damaged goods, delayed delivery, missing items) should be resolved directly between the buyer and supplier. IndNetGlobal may provide mediation support through the platform dispute resolution tools if both parties agree.',
  },
  {
    title: 'Logistics Partners',
    content:
      'IndNetGlobal does not directly partner with or endorse specific logistics providers. Buyers and suppliers are free to choose their preferred freight forwarders, carriers, and logistics partners based on their requirements and agreements.',
  },
];

export default function ShippingPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <Truck className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white tracking-tight lg:text-5xl">Shipping Policy</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto leading-relaxed">
            Last updated: June 8, 2026. This policy explains how shipping and delivery works for transactions facilitated through IndNetGlobal.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="content-card p-6 bg-slate-50/50 rounded-2xl">
                <Package className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Buyer-Supplier Direct</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Shipping is handled directly between transacting parties with agreed Incoterms and logistics.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <Globe className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Global Trade Support</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Geo-commerce tools help identify suppliers, trade corridors, and regional logistics options.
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
