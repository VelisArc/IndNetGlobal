import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Bot, Braces, KeyRound, Network, ShieldCheck } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'API Integrations and AI Agent Policy',
  description:
    'IndNetGlobal API integration policy and agent discovery guide, including public API access, workspace API keys, OpenAPI documentation, and sitemap links.',
  alternates: { canonical: '/api-integrations' },
  openGraph: {
    title: 'API Integrations Policy - IndNetGlobal',
    description: 'Public API and AI agent integration guide for IndNetGlobal.',
    url: '/api-integrations',
    type: 'article',
  },
};

const sections = [
  {
    icon: Network,
    title: 'Discover the API',
    description:
      'The OpenAPI reference describes available routes and request shapes. Public catalog routes can be read without a workspace key; private workspace routes require an authorized user credential.',
    links: [
      { href: '/api/docs', label: 'Interactive API reference' },
      { href: '/api/docs-json', label: 'OpenAPI JSON' },
      { href: '/sitemap.xml', label: 'XML sitemap' },
    ],
  },
  {
    icon: KeyRound,
    title: 'Workspace API keys',
    description:
      'An organization owner or permitted workspace role can create a key from Workspace → API Keys. A key works only for the scopes and workspace access granted to its owner. Manage and revoke keys from the same page.',
    links: [{ href: '/workspace/api-keys', label: 'Open workspace API keys' }],
  },
  {
    icon: ShieldCheck,
    title: 'Credentials and data boundaries',
    description:
      'For key-based private API calls, send the secret in the x-api-key HTTP header over HTTPS. Store it in a server-side secret store. Do not place it in browser code, a URL, source control, prompts, or logs. Never request or expose another organization’s private data.',
    links: [
      { href: '/security', label: 'Security information' },
      { href: '/terms', label: 'Terms of Service' },
    ],
  },
  {
    icon: Bot,
    title: 'AI agents and automated clients',
    description:
      'Agents may use this public guide, sitemap, and OpenAPI reference to discover the service. An agent must use only credentials explicitly provisioned by the workspace, follow the granted scopes, respect API responses and rate limits, and stop on authorization errors. Public documentation does not grant access to private workspace data.',
    links: [
      { href: '/llms.txt', label: 'AI discovery index (llms.txt)' },
      { href: '/api-integrations.md', label: 'Plain-text integration guide' },
    ],
  },
];

export default function ApiIntegrationsPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <Braces className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold tracking-tight text-white lg:text-5xl">API Integrations Policy</h1>
          <p className="mx-auto max-w-2xl text-base leading-relaxed text-white/80">
            Public integration guidance for developers and AI agents connecting to IndNetGlobal.
          </p>
        </div>
      </section>

      <main className="section-compact">
        <div className="page-shell mx-auto max-w-5xl">
          <div className="mb-6 content-card rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Service discovery</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Last updated: December 26, 2026 · API v2.1.0. Primary base URL:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">https://api.indnet.in/api/v1</code> (alternate:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">https://api.indnetglobal.com/api/v1</code>, same-origin proxy:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">https://indnet.in/api/v1</code>). Key management and legal holds require an interactive bearer session; integration keys support optional rotation overlap up to 3,600 seconds.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/api/docs" className="inline-flex items-center gap-2 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">Browse API reference <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/api-integrations.md" className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-slate-900">Read plain-text guide</Link>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {sections.map((section) => (
              <article key={section.title} className="content-card rounded-2xl bg-white p-6 shadow-sm">
                <section.icon className="mb-4 h-5 w-5 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">{section.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{section.description}</p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
                        {link.label}<ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="mt-6 content-card rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-base font-bold text-slate-900">Example: public catalog request</h2>
            <p className="mt-2 text-sm text-slate-600">Public catalog discovery does not require a workspace key.</p>
            <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs leading-6 text-slate-100"><code>curl https://api.indnet.in/api/v1/public/catalog/categories</code></pre>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">For private API routes, provision a scoped workspace key (or platform key for admin routes) and send it in the <code>x-api-key</code> header. Downloaded <code>.pem</code> files contain Base64-encoded bearer tokens (not encryption). Consult the OpenAPI reference for supported operations and scopes.</p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
