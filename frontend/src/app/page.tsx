import Link from 'next/link';
import type { Metadata } from 'next';
import Script from 'next/script';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Factory,
  FileText,
  Globe2,
  MapPin,
  PackageSearch,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Warehouse,
} from '@/components/icons/lucide-fallback';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { getPublicPlans, planFeatureLabel } from '@/lib/public-plans';
import { getSiteOrigin } from '@/lib/site-origin';

export const metadata: Metadata = {
  title: 'Verified B2B Supplier Network and Procurement OS',
  description:
    'Discover verified B2B suppliers, manage private procurement workflows, run product inquiries and quotes, protect documents, and map geo-commerce opportunities with IndNetGlobal.',
  keywords: [
    'B2B marketplace India',
    'verified suppliers',
    'procurement OS',
    'supplier discovery',
    'product inquiries',
    'B2B quotes',
    'purchase orders',
    'geo commerce',
    'industrial procurement',
    'supply chain platform',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'A secure B2B operating network for supplier discovery, product inquiries, BOM procurement, documents, approvals, and geo-commerce.',
    url: '/',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'IndNetGlobal B2B Platform',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description:
      'A secure B2B operating network for supplier discovery, procurement, and geo-commerce.',
    images: ['/og-image.png'],
  },
};

const heroSignals = [
  'Verified supplier discovery',
  'Private procurement workspace',
  'Geo commerce intelligence',
];

const metrics = [
  { value: 'Free', label: 'Start with a workspace' },
  { value: 'Direct', label: 'Buyer-supplier connection' },
  { value: 'Private', label: 'Company data control' },
  { value: 'Mapped', label: 'Industrial location signals' },
];

const platformBlocks = [
  {
    href: '/supplier-network',
    icon: Building2,
    title: 'Supplier Network',
    desc: 'Evaluate company profiles, capabilities, certifications, and operating locations before you engage.',
    stat: 'Verify',
  },
  {
    href: '/procurement',
    icon: ClipboardList,
    title: 'Procurement OS',
    desc: 'Move inquiries, BOMs, quotes, approvals, purchase orders, and documents through one controlled workspace.',
    stat: 'Operate',
  },
  {
    href: '/geo-commerce',
    icon: MapPin,
    title: 'Geo Commerce',
    desc: 'Read industrial clusters, warehouses, suppliers, and corridors through map-based commerce context.',
    stat: 'Locate',
  },
];

const operatingFlow = [
  {
    step: '01',
    title: 'Discover',
    desc: 'Search products, suppliers, locations, and manufacturing categories.',
  },
  {
    step: '02',
    title: 'Qualify',
    desc: 'Compare supplier details, documents, capabilities, and fit.',
  },
  {
    step: '03',
    title: 'Source',
    desc: 'Send product inquiries, review quotes, and route approvals.',
  },
  {
    step: '04',
    title: 'Control',
    desc: 'Keep orders, documents, audit trails, and team activity together.',
  },
];

const categories = [
  { icon: Factory, name: 'Industrial Machinery' },
  { icon: PackageSearch, name: 'Electronics Components' },
  { icon: Warehouse, name: 'Construction Materials' },
  { icon: Truck, name: 'Automotive Parts' },
  { icon: FileText, name: 'Chemicals & Materials' },
  { icon: Users, name: 'Supplier Services' },
];

const featureGroups = [
  {
    title: 'Discover and qualify',
    icon: Search,
    summary: 'Find the right supplier before you engage.',
    items: [
      { label: 'Marketplace search', desc: 'Products, suppliers, categories and locations', href: '/search' },
      { label: 'Supplier profiles', desc: 'Capabilities, certifications and contact details', href: '/search?type=suppliers' },
      { label: 'Category coverage', desc: 'Industrial categories and sub-categories', href: '/categories' },
      { label: 'Geo commerce map', desc: 'Clusters, warehouses and transport corridors', href: '/geo-commerce' },
      { label: 'Company verification', desc: 'Verified identities and trust signals', href: '/workspace/verification' },
    ],
  },
  {
    title: 'Source and connect',
    icon: ArrowLeftRight,
    summary: 'Turn interest into a tracked conversation.',
    items: [
      { label: 'Product connections', desc: 'Connect to listings and track seller approval', href: '/workspace/connections' },
      { label: 'Company connections', desc: 'Direct buyer-supplier relationships', href: '/workspace/suppliers' },
      { label: 'Sourcing requests', desc: 'Route requirements to your network or open pool', href: '/workspace/rfqs' },
      { label: 'Product inquiries', desc: 'Ask sellers directly from any listing', href: '/workspace/inquiries' },
      { label: 'Quotes and comparison', desc: 'Review, compare and accept quotations', href: '/workspace/quotes' },
      { label: 'Messages', desc: 'Keep every deal conversation in one thread', href: '/workspace/chat' },
    ],
  },
  {
    title: 'Procure and deliver',
    icon: ClipboardList,
    summary: 'Run the order from approval to delivery.',
    items: [
      { label: 'Products and BOM', desc: 'Publish catalog items and bill of materials', href: '/workspace/products' },
      { label: 'Approvals', desc: 'Route purchases through internal sign-off', href: '/workspace/approvals' },
      { label: 'Purchase orders', desc: 'Issue and track POs end to end', href: '/workspace/orders' },
      { label: 'Payments', desc: 'Record and reconcile supplier payments', href: '/workspace/payments' },
      { label: 'Purchases', desc: 'Order history, status and delivery', href: '/workspace/purchases' },
      { label: 'Inventory', desc: 'Track stock levels and reorder points', href: '/workspace/inventory' },
      { label: 'Shipments', desc: 'Dispatch, transit and delivery milestones', href: '/workspace/shipments' },
      { label: 'Documents', desc: 'Invoices, drawings, certificates and contracts', href: '/workspace/documents' },
    ],
  },
  {
    title: 'Run and govern',
    icon: ShieldCheck,
    summary: 'Keep people, data and spend accountable.',
    items: [
      { label: 'Team and roles', desc: 'Invite members and scope permissions', href: '/workspace/team' },
      { label: 'Audit log', desc: 'Every action attributed to a person', href: '/workspace/audit' },
      { label: 'Analytics', desc: 'Sourcing performance and spend signals', href: '/workspace/analytics' },
      { label: 'AI assistant', desc: 'Guided answers across your workspace', href: '/workspace/assistant' },
      { label: 'API keys and integrations', desc: 'Automate discovery and procurement', href: '/workspace/api-keys' },
      { label: 'Subscription and usage', desc: 'Plan limits reflected live', href: '/workspace/subscriptions' },
      { label: 'Location workspace', desc: 'Locate suppliers and plan corridors', href: '/workspace/geo' },
      { label: 'Settings and preferences', desc: 'Notifications, security and defaults', href: '/workspace/settings' },
    ],
  },
];

const planDescriptions: Record<string, string> = {
  free: 'For buyers and suppliers starting with supplier discovery.',
  premium: 'For teams running private sourcing, quotes and approvals.',
  enterprise: 'For multi-location operations with governance and API needs.',
};

const proofRows = [
  { label: 'Supplier identity', value: 'Company, location, capability' },
  { label: 'Procurement records', value: 'Inquiry, quote, approval, order' },
  { label: 'Workspace controls', value: 'Team roles, documents, audit' },
  { label: 'Market context', value: 'Products, categories, geo signals' },
];

function buildStructuredData(origin: string) {
  return [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'IndNetGlobal',
    url: origin,
    description: 'Verified B2B supplier network and procurement operating system',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${origin}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'IndNetGlobal',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: origin,
    description:
      'Secure B2B supplier discovery and procurement operating system for verified profiles, product inquiries, documents, approvals, and geo-commerce.',
    offers: {
      '@type': 'AggregateOffer',
      lowPrice: '0',
      highPrice: '2999',
      priceCurrency: 'INR',
      offerCount: '2',
      category: 'Free and Premium plans; Enterprise by arrangement',
    },
    publisher: {
      '@type': 'Organization',
      name: 'IndNetGlobal',
      url: origin,
      logo: `${origin}/brand-logo.png`,
    },
  },
  ];
}

export const revalidate = 300;

export default async function HomePage() {
  const [plans, origin] = await Promise.all([getPublicPlans(), getSiteOrigin()]);
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Script
        id="page-structured-data"
        type="application/ld+json"
        strategy="lazyOnload"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(buildStructuredData(origin)),
        }}
      />
      <PublicHeader />

      <main>
        <section className="relative isolate overflow-hidden border-b border-slate-200 bg-slate-50">
          <div
            className="absolute inset-0 -z-10 bg-cover bg-center opacity-95"
            style={{ backgroundImage: 'url(/background.png)' }}
          />
          <div className="absolute inset-0 -z-10 bg-white/50" />
          <div className="page-shell grid min-h-[calc(100svh-10rem)] items-center py-14 sm:py-16 lg:py-20">
            <div className="max-w-4xl">
              <div className="mb-7 inline-flex border border-slate-300 bg-white/85 px-4 py-2 text-xs font-medium text-slate-600">
                B2B Operating Network - India-first supplier and procurement platform
              </div>

              <h1 className="max-w-3xl text-5xl font-semibold leading-tight text-slate-900 sm:text-6xl lg:text-7xl">
                IndNetGlobal
              </h1>
              <p className="mt-5 max-w-2xl text-base font-medium leading-7 text-slate-600 sm:text-lg">
                A private B2B workspace for verified supplier discovery, direct
                product inquiries, controlled procurement workflows, and
                geo-commerce intelligence.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/search"
                  className="inline-flex items-center justify-center gap-2 border border-slate-900 bg-slate-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-slate-800"
                >
                  Explore Marketplace
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-2 border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-slate-900"
                >
                  Create Free Workspace
                </Link>
              </div>

              <div className="mt-9 grid max-w-3xl gap-px border border-slate-200 bg-slate-200 sm:grid-cols-3">
                {heroSignals.map((item) => (
                  <div key={item} className="bg-white/90 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {item}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-slate-200 bg-white">
          <div className="page-shell grid grid-cols-2 border-x border-slate-200 lg:grid-cols-4">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="border-b border-r border-slate-200 px-5 py-7 last:border-r-0 lg:border-b-0"
              >
                <p className="text-3xl font-semibold text-slate-900">
                  {metric.value}
                </p>
                <p className="mt-2 text-xs font-medium uppercase text-slate-500">
                  {metric.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-slate-50 py-16 lg:py-20">
          <div className="page-shell">
            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-end">
              <div>
                <div className="inline-flex items-center gap-2 border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-600">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  Platform Modules
                </div>
                <h2 className="mt-5 max-w-2xl text-3xl font-semibold leading-tight text-slate-900 lg:text-5xl">
                  One operating system for discovery, sourcing, and control.
                </h2>
              </div>
              <p className="max-w-2xl text-sm font-medium leading-7 text-slate-600 lg:justify-self-end">
                Bring public market discovery and private operations into a
                single flow without giving up control of sensitive company data.
              </p>
            </div>

            <div className="mt-10 grid gap-px border border-slate-200 bg-slate-200 lg:grid-cols-3">
              {platformBlocks.map((block) => (
                <Link
                  key={block.title}
                  href={block.href}
                  className="group bg-white p-6 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between">
                    <div className="grid h-12 w-12 place-items-center border border-slate-250 bg-slate-50 text-slate-900 transition-colors group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white">
                      <block.icon className="h-5 w-5" />
                    </div>
                    <span className="border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase text-slate-500">
                      {block.stat}
                    </span>
                  </div>
                  <h3 className="mt-8 text-xl font-semibold text-slate-900">
                    {block.title}
                  </h3>
                  <p className="mt-3 min-h-20 text-sm font-medium leading-6 text-slate-600">
                    {block.desc}
                  </p>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                    Open module
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-slate-200 bg-white py-16 lg:py-20">
          <div className="page-shell">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase text-slate-600">
                <ClipboardList className="h-4 w-4 text-slate-700" />
                Platform capabilities
              </div>
              <h2 className="mt-5 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                Every module your sourcing team needs.
              </h2>
              <p className="mt-4 max-w-2xl text-sm font-medium leading-7 text-slate-600">
                Discovery, connections, inquiries, quotes, approvals, orders,
                logistics, documents, governance and integrations run in one
                workspace with a single audit trail.
              </p>
            </div>

            <div className="mt-10 grid gap-px border border-slate-200 bg-slate-200 md:grid-cols-2 xl:grid-cols-4">
              {featureGroups.map((group) => (
                <div key={group.title} className="bg-white p-6">
                  <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center border border-slate-200 bg-slate-50 text-slate-800">
                      <group.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {group.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium leading-5 text-slate-500">
                        {group.summary}
                      </p>
                    </div>
                  </div>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {group.items.map((item) => (
                      <li key={item.label}>
                        <Link
                          href={item.href}
                          className="group flex items-start gap-2.5 py-3"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>
                            <span className="block text-sm font-medium text-slate-900 group-hover:text-slate-700">
                              {item.label}
                            </span>
                            <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                              {item.desc}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white py-16 lg:py-20">
          <div className="page-shell grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div className="lg:sticky lg:top-24">
              <div className="inline-flex items-center gap-2 border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase text-slate-600">
                <ShieldCheck className="h-4 w-4 text-blue-700" />
                Private by default
              </div>
              <h2 className="mt-5 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                Keep every supplier decision connected to its record.
              </h2>
              <p className="mt-4 max-w-xl text-sm font-medium leading-7 text-slate-600">
                Search results, inquiries, quotes, approvals, documents, and
                purchase orders stay in one controlled workspace.
              </p>
              <div className="mt-8 grid gap-px border border-slate-200 bg-slate-200">
                {proofRows.map((row) => (
                  <div
                    key={row.label}
                    className="grid gap-1 bg-white px-4 py-4 sm:grid-cols-[0.6fr_1fr]"
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {row.label}
                    </p>
                    <p className="text-sm font-medium text-slate-600">
                      {row.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-px border border-slate-200 bg-slate-200 sm:grid-cols-2">
              {operatingFlow.map((item) => (
                <div key={item.step} className="bg-slate-50 p-6">
                  <span className="text-xs font-semibold uppercase text-slate-500">
                    {item.step}
                  </span>
                  <h3 className="mt-5 text-xl font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm font-medium leading-6 text-slate-600">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-slate-50 py-16 lg:py-20">
          <div className="page-shell">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-600">
                  <Globe2 className="h-4 w-4 text-emerald-700" />
                  Marketplace Coverage
                </div>
                <h2 className="mt-5 max-w-2xl text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                  Source across critical industrial categories.
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/categories"
                  className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900"
                >
                  Explore All Categories
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/search"
                  className="inline-flex items-center gap-2 border border-slate-900 bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  Browse Marketplace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="grid gap-px border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category) => (
                <Link
                  key={category.name}
                  href={`/categories/${category.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')}`}
                  className="group flex min-h-24 items-center justify-between bg-white px-5 py-5 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center gap-4">
                    <div className="grid h-11 w-11 place-items-center border border-slate-250 bg-slate-50 text-slate-900 group-hover:border-slate-900">
                      <category.icon className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-semibold text-slate-900">
                      {category.name}
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white py-16 lg:py-20" aria-labelledby="home-plans">
          <div className="page-shell">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-blue-700" />
                  Plans
                </div>
                <h2 id="home-plans" className="mt-5 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                  Plans that grow with your procurement.
                </h2>
                <p className="mt-4 max-w-2xl text-sm font-medium leading-7 text-slate-600">
                  Start free, upgrade when your team needs unlimited inquiries,
                  analytics, API access or dedicated onboarding. Enterprise is
                  arranged directly with our team.
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex shrink-0 items-center gap-2 border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900"
              >
                Compare all plans
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-px border border-slate-200 bg-slate-200 lg:grid-cols-3">
              {plans.map((plan) => {
                const contactOnly = plan.contact_only === true;
                const popular = plan.id === 'premium';
                const href = contactOnly
                  ? '/contact'
                  : popular
                    ? '/register?plan=premium'
                    : '/register';
                const cta = contactOnly
                  ? 'Contact sales'
                  : popular
                    ? 'Start Premium'
                    : 'Create free workspace';
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col bg-white p-6 ${popular ? 'border-t-2 border-slate-900' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-slate-900">
                        {plan.name}
                      </h3>
                      {popular && (
                        <span className="border border-slate-300 bg-slate-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                          Most popular
                        </span>
                      )}
                    </div>
                    <p className="mt-1 min-h-10 text-sm font-medium leading-5 text-slate-500">
                      {planDescriptions[plan.id] || 'B2B workspace plan'}
                    </p>
                    <p className="mt-4 text-3xl font-semibold text-slate-900">
                      {contactOnly
                        ? 'Custom'
                        : plan.price > 0
                          ? `INR ${plan.price.toLocaleString('en-IN')}`
                          : 'Free'}
                      <span className="ml-1 text-xs font-medium text-slate-500">
                        {contactOnly ? 'pricing' : plan.price > 0 ? '/ month' : 'forever'}
                      </span>
                    </p>
                    <Link
                      href={href}
                      className={`mt-5 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-colors ${
                        contactOnly
                          ? 'border border-slate-300 bg-white text-slate-900 hover:border-slate-900'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {cta}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <ul className="mt-5 space-y-2.5 border-t border-slate-200 pt-5">
                      {plan.features.slice(0, 6).map((feature) => (
                        <li
                          key={feature}
                          className="flex gap-2 text-sm font-medium text-slate-600"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          {planFeatureLabel(feature)}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-white py-16 lg:py-20">
          <div className="page-shell">
            <div className="grid border border-slate-200 bg-slate-900 text-white lg:grid-cols-[1fr_0.75fr]">
              <div className="p-7 sm:p-10 lg:p-12">
                <div className="inline-flex items-center gap-2 border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold uppercase text-slate-200">
                  <BarChart3 className="h-4 w-4 text-amber-400" />
                  Workspace ready
                </div>
                <h2 className="mt-6 max-w-3xl text-3xl font-semibold leading-tight lg:text-5xl">
                  Build a cleaner supplier network from the first search.
                </h2>
                <p className="mt-4 max-w-2xl text-sm font-medium leading-7 text-slate-300">
                  Start free, invite your team, list products, discover
                  suppliers, and move every sourcing conversation into one
                  controlled B2B workspace.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link
                    href="/register"
                    className="inline-flex items-center justify-center gap-2 border border-white bg-white px-6 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100"
                  >
                    Create Free Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center justify-center border border-white/30 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10"
                  >
                    Talk to Sales
                  </Link>
                </div>
              </div>
              <div className="grid border-t border-white/10 lg:border-l lg:border-t-0">
                {[
                  'No marketplace commission',
                  'Free plan for new users',
                  'Paid upgrades via Razorpay',
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 border-b border-white/10 px-6 py-5 last:border-b-0"
                  >
                    <span className="grid h-8 w-8 place-items-center border border-white/20 bg-white/5">
                      <Check className="h-4 w-4 text-emerald-400" />
                    </span>
                    <span className="text-sm font-medium text-slate-100">
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-8" aria-labelledby="api-integrations-home-title">
          <div className="page-shell flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center border border-slate-200 bg-white text-slate-800"><FileText className="h-5 w-5" /></span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Developer resources</p>
                <h2 id="api-integrations-home-title" className="mt-1 text-lg font-bold text-slate-900">API integrations and AI agent access</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-600">Find the API usage guide, OpenAPI reference, and public discovery files for automated clients.</p>
              </div>
            </div>
            <Link href="/api-integrations" className="inline-flex shrink-0 items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900">
              Read integration guide <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
