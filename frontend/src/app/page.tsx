import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Globe2,
  MapPin,
  PackageSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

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
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'IndNetGlobal B2B Platform' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IndNetGlobal | Verified B2B Supplier Network and Procurement OS',
    description: 'A secure B2B operating network for supplier discovery, procurement, and geo-commerce.',
    images: ['/og-image.png'],
  },
};

const stats = [
  { value: 'Verify', label: 'Supplier profiles' },
  { value: 'Source', label: 'Inquiries and quotes' },
  { value: 'Control', label: 'Private company data' },
  { value: 'Map', label: 'Geo-commerce signals' },
];

const modules = [
  { href: '/supplier-network', icon: Building2, title: 'Supplier Intelligence', desc: 'Discover verified manufacturers, evaluate capability, and build a qualified supplier network.' },
  { href: '/procurement', icon: FileText, title: 'Procurement Workspace', desc: 'Move BOMs, inquiries, quotes, approvals, orders, and documents through one operating system.' },
  { href: '/geo-commerce', icon: MapPin, title: 'Geo Commerce', desc: 'Map industrial clusters, warehouses, trade corridors, and location-based opportunity.' },
];

const workflow = [
  { step: '01', title: 'Discover', desc: 'Search products, suppliers, capabilities, and industrial regions.' },
  { step: '02', title: 'Qualify', desc: 'Compare verification, certifications, location, MOQ, and fit.' },
  { step: '03', title: 'Source', desc: 'Send product inquiries, compare quotes, and route approvals with context.' },
  { step: '04', title: 'Operate', desc: 'Track orders, documents, inventory, and supplier performance.' },
];

const categories = [
  'Industrial Machinery',
  'Electronics Components',
  'Chemicals & Materials',
  'Automotive Parts',
  'Construction Materials',
  'Pharmaceuticals',
];

export default function HomePage() {
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'IndNetGlobal',
      url: 'https://indnet.in',
      description: 'Verified B2B supplier network and procurement operating system',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'https://indnet.in/search?q={search_term_string}',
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
      url: 'https://indnet.in',
      description:
        'Secure B2B supplier discovery and procurement operating system for verified profiles, product inquiries, documents, approvals, and geo-commerce.',
      offers: {
        '@type': 'AggregateOffer',
        lowPrice: '0',
        highPrice: '4999',
        priceCurrency: 'INR',
        offerCount: '3',
        category: 'Free registration with paid upgrades',
      },
      publisher: {
        '@type': 'Organization',
        name: 'IndNetGlobal',
        url: 'https://indnet.in',
        logo: 'https://indnet.in/logo.png',
      },
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans" style={{ backgroundImage: 'url(/background.png)', backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', backgroundAttachment: 'fixed' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <PublicHeader />

      <section className="relative overflow-hidden border-b border-slate-200 bg-white pb-12 pt-8 lg:pb-20 lg:pt-12">
        <div className="page-shell relative z-10">
          <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white rounded-none">
                <Sparkles className="h-3.5 w-3.5 text-white" />
                The operating network for modern B2B commerce
              </div>
              <h1 className="mt-6 max-w-4xl text-3xl font-black leading-[1.1] tracking-tight text-slate-900 sm:text-4xl sm:leading-[1.05] lg:text-5xl xl:text-6xl">
                Build a supply chain that moves with{' '}
                <span className="border-b-4 border-slate-900 text-slate-900">
                  confidence.
                </span>
              </h1>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base lg:text-lg">
                IndNetGlobal connects verified supplier discovery, private procurement operations, product inquiries, document controls, and geo intelligence in one secure B2B platform.
              </p>
              <div className="mt-8 flex flex-col gap-3.5 sm:flex-row">
                <Link href="/search" className="inline-flex items-center justify-center gap-2 rounded-none bg-slate-900 px-6 py-3.5 text-sm font-bold text-white transition-all duration-150 hover:bg-slate-800">
                  Explore Marketplace
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/register" className="inline-flex items-center justify-center gap-2 rounded-none border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-900 transition-all duration-150 hover:bg-slate-50 hover:border-slate-500">
                  Create Free Workspace
                </Link>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500">
                {['No transaction commission', 'Direct buyer-supplier connection', 'Private data isolation'].map((item) => (
                  <span key={item} className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-slate-900" />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="relative overflow-hidden rounded-none border-2 border-slate-900 bg-white shadow-none">
                <div className="flex items-center justify-between border-b-2 border-slate-900 px-5 py-4 bg-slate-50">
                  <div>
                    <p className="text-[0.68rem] font-extrabold uppercase tracking-wider text-slate-500">Network Command Center</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">Procurement overview</p>
                  </div>
                  <span className="flex items-center gap-1.5 rounded-none bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white border border-slate-900">
                    <ShieldCheck className="h-3 w-3" /> Secure
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-px bg-slate-200">
                  {[
                    { icon: Building2, label: 'Supplier profiles', value: 'Verify' },
                    { icon: PackageSearch, label: 'Private sourcing', value: 'Control' },
                    { icon: BarChart3, label: 'Audit visibility', value: 'Track' },
                  ].map((item) => (
                    <div key={item.label} className="bg-white p-4 rounded-none">
                      <item.icon className="h-4 w-4 text-slate-900" />
                      <p className="mt-3 text-xl font-black tracking-tight text-slate-900">{item.value}</p>
                      <p className="mt-0.5 text-xs text-slate-500 font-bold uppercase tracking-wider">{item.label}</p>
                    </div>
                  ))}
                </div>
                <div className="p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">Operating workspace</p>
                    <span className="text-xs font-bold text-slate-500">Secure by design</span>
                  </div>
                  <div className="space-y-2.5">
                    {[
                      { name: 'Supplier verification', meta: 'Profiles, documents, capabilities', status: 'Trust', tone: 'bg-white text-slate-900 border border-slate-900' },
                      { name: 'Private procurement', meta: 'BOMs, inquiries, quotes, approvals', status: 'Control', tone: 'bg-slate-100 text-slate-900 border border-slate-200' },
                      { name: 'Operational records', meta: 'Orders, documents, audit trails', status: 'Secure', tone: 'bg-slate-900 text-white border border-slate-900' },
                    ].map((row) => (
                      <div key={row.name} className="flex items-center gap-3 rounded-none border border-slate-200 bg-white px-3.5 py-3 transition-colors hover:bg-slate-50">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-none bg-slate-50 border border-slate-200">
                          <FileText className="h-4 w-4 text-slate-900" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900">{row.name}</p>
                          <p className="text-xs text-slate-500 font-medium">{row.meta}</p>
                        </div>
                        <span className={`rounded-none px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider ${row.tone}`}>{row.status}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 rounded-none bg-slate-900 p-4 text-white border border-slate-900">
                    <p className="text-[0.68rem] font-extrabold uppercase tracking-wider text-slate-400">Security posture</p>
                    <div className="mt-2 flex items-end justify-between">
                      <p className="text-2xl font-black tracking-tight">Private by default</p>
                      <ShieldCheck className="h-7 w-7 text-white" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-slate-200 bg-slate-50 text-slate-900">
        <div className="page-shell grid grid-cols-2 lg:grid-cols-4 [&>*:nth-child(odd)]:border-r [&>*:nth-child(odd)]:lg:border-r [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:lg:border-b-0">
          {stats.map((stat, i) => (
            <div
              key={stat.label}
              className={`px-4 py-6 sm:px-6 sm:py-8 text-center lg:text-left border-slate-200 ${
                i < 2 ? 'border-b lg:border-b-0' : ''
              } ${i % 2 === 0 ? 'border-r lg:border-r' : 'lg:border-r'} [&:last-child]:lg:border-r-0`}
            >
              <p className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">{stat.value}</p>
              <p className="mt-1.5 text-[0.68rem] font-black uppercase tracking-widest text-slate-500">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section-compact bg-white text-slate-900">
        <div className="page-shell">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-3.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider text-white rounded-none">
              Connected Platform
            </span>
            <h2 className="mt-5 text-3xl font-black tracking-tight text-slate-900 lg:text-5xl leading-tight">
              More than a directory. <br/>
              <span className="border-b-4 border-slate-900 text-slate-900">A system for how business gets done.</span>
            </h2>
            <p className="mt-4 text-sm text-slate-600 max-w-xl mx-auto leading-relaxed font-medium">
              Unify market discovery and private operations without giving up control of sensitive company data.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {modules.map((module, index) => (
              <Link 
                key={module.title} 
                href={module.href} 
                className="group relative overflow-hidden rounded-none border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-slate-950 hover:bg-slate-50/50"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="grid h-11 w-11 place-items-center rounded-none bg-slate-50 border border-slate-200 text-slate-900 group-hover:bg-slate-900 group-hover:text-white transition-all duration-150">
                    <module.icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-black tracking-wider text-slate-400">0{index + 1}</span>
                </div>
                <h3 className="mt-6 text-lg font-bold tracking-tight text-slate-900 transition-colors duration-150">{module.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{module.desc}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-900">
                  Explore module <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-slate-50 section-compact text-slate-900 border-y border-slate-200">
        <div className="page-shell grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-3.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider text-white rounded-none">
              One Operating Flow
            </span>
            <h2 className="mt-5 text-3xl font-black tracking-tight text-slate-900 leading-tight">Keep context from first search to final order.</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">Every decision stays connected to the supplier, requirement, quote, approval, and document that shaped it.</p>
            <div className="mt-7 space-y-3.5">
              {['Verified public discovery', 'Confidential sourcing workspace', 'Real-time operational visibility'].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm font-bold text-slate-800">
                  <span className="grid h-5 w-5 place-items-center rounded-none bg-slate-900 text-white border border-slate-900"><Check className="h-3 w-3" /></span>
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {workflow.map((item) => (
              <div key={item.step} className="rounded-none border border-slate-200 bg-white p-5 transition-colors hover:border-slate-900">
                <span className="text-[11px] font-black tracking-widest text-slate-400 uppercase">{item.step}</span>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-compact bg-white text-slate-900">
        <div className="page-shell">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-3.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider text-white rounded-none">
                Marketplace Coverage
              </span>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-900">Source across critical industries.</h2>
            </div>
            <Link href="/search" className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-900 hover:border-b-2 hover:border-slate-900">Browse marketplace <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <Link 
                key={category} 
                href={`/categories/${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} 
                className="flex items-center justify-between rounded-none border border-slate-200 bg-white px-4 py-4 text-sm font-semibold text-slate-700 transition-all duration-150 hover:border-slate-900 hover:bg-slate-50 hover:text-slate-900"
              >
                {category}
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-20 bg-white text-slate-900">
        <div className="page-shell">
          <div className="relative overflow-hidden rounded-none border-2 border-slate-900 bg-slate-50 px-6 py-12 text-center lg:px-12 lg:py-16 shadow-none">
            <Globe2 className="mx-auto h-8 w-8 text-slate-900 animate-pulse" />
            <h2 className="mx-auto mt-5 max-w-3xl text-3xl font-black tracking-tight text-slate-900 lg:text-4xl">Ready to build a stronger supplier network?</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-500 font-medium">Start free, discover verified partners, and bring active sourcing into one secure workspace.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row relative z-10">
              <Link href="/register" className="inline-flex items-center justify-center gap-2 rounded-none bg-slate-900 px-6 py-3.5 text-sm font-bold text-white transition-all duration-150 hover:bg-slate-800">
                Create Free Workspace <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact" className="inline-flex items-center justify-center rounded-none border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-900 transition-colors duration-150 hover:bg-slate-50 hover:border-slate-500">Talk to Sales</Link>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
