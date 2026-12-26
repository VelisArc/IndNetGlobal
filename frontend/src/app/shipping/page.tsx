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
      'IndNetGlobal is a B2B platform that connects buyers with suppliers and records marketplace orders. Physical shipping is fulfilled by the seller, either with the seller’s own logistics or through a third-party logistics partner chosen on the platform. IndNetGlobal is not the carrier, freight forwarder or insurer and does not take possession of goods.',
  },
  {
    title: 'Seller Shipping',
    content:
      'A seller may ship orders itself. In that case the seller sets a flat shipping fee on the listing, which is shown at checkout and included in the order total. The seller is responsible for packing, handover, tracking and delivery updates.',
  },
  {
    title: 'Third-Party Logistics Quotes',
    content:
      'A seller may instead request a logistics partner from the platform’s shipping desk. The logistics company quotes a charge based on pickup and delivery locations and distance. Once the seller accepts the quote, the shipping charge joins the order total and the buyer pays the final amount. The quote, provider, ETA and tracking number are recorded on the order.',
  },
  {
    title: 'Shipping Terms',
    content:
      'Incoterms, freight mode, insurance and customs clearance for business shipments are agreed between the buyer, the seller and any logistics partner. IndNetGlobal records the shipping charge but does not set or enforce carrier terms for transactions.',
  },
  {
    title: 'Delivery Coordination',
    content:
      'Once an order is confirmed, the seller is responsible for fulfilling it according to the agreed delivery schedule. Tracking updates, signed carrier webhook events, shipment incident notes, and delivery milestones are recorded in the workspace or communicated directly by the seller or logistics partner.',
  },
  {
    title: 'International Shipments',
    content:
      'For international B2B transactions, buyers and sellers are responsible for compliance with export/import regulations, customs documentation, duties, and taxes. IndNetGlobal provides tools for geo-commerce discovery but does not handle customs or trade compliance.',
  },
  {
    title: 'Dispute Resolution',
    content:
      'Shipping disputes (damaged goods, delayed delivery, missing items) should be resolved directly between the buyer, seller and logistics partner. IndNetGlobal may provide mediation support through platform tools if both parties agree.',
  },
  {
    title: 'Logistics Partners',
    content:
      'Companies that opt in to “We ship orders for other companies” appear in the logistics partner directory. Listing is not an endorsement or a guarantee of service. Sellers and buyers remain responsible for choosing a partner and agreeing terms.',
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
            Last updated: December 26, 2026. This policy explains self-shipping, carrier tracking updates, and third-party logistics quotes for marketplace orders.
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
                  Sellers ship themselves with a flat fee, or request a logistics partner that quotes by distance.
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
