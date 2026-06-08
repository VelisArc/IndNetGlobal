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
    <div className="min-h-screen bg-white text-slate-900">
      <PublicHeader />
      <section className="border-b border-slate-200 bg-slate-950 py-14 text-white">
        <div className="page-shell">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 border border-white/20 px-3 py-1 text-[0.68rem] font-black uppercase tracking-wider text-white">
              <Truck className="h-3.5 w-3.5" />
              Shipping Policy
            </span>
            <h1 className="mt-5 text-4xl font-black tracking-tight lg:text-5xl">
              B2B shipping and delivery terms for platform-facilitated transactions.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Last updated: June 8, 2026. This policy explains how shipping and delivery works for transactions facilitated through IndNetGlobal.
            </p>
          </div>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="border border-slate-200 bg-slate-50 p-5">
                <Package className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">Buyer-Supplier Direct</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Shipping is handled directly between transacting parties with agreed Incoterms and logistics.
                </p>
              </div>
              <div className="border border-slate-200 bg-white p-5">
                <Globe className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">Global Trade Support</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Geo-commerce tools help identify suppliers, trade corridors, and regional logistics options.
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
