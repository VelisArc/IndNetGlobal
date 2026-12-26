import type { Metadata } from 'next';
import { Activity, FileCheck2, KeyRound, LockKeyhole, ServerCog, ShieldCheck } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Security',
  description:
    'Learn about IndNetGlobal security controls for authentication, authorization, rate limiting, audit logs, security headers, file handling, and private workspace data.',
  alternates: {
    canonical: '/security',
  },
  openGraph: {
    title: 'Security - IndNetGlobal',
    description: 'Enterprise-grade security for B2B procurement and supplier data.',
    url: '/security',
    type: 'website',
  },
};

const controls = [
  { icon: KeyRound, title: 'Account & API Key Protection', text: 'JWT sessions, refresh rotation, optional 2FA, session revocation, and SHA-256 hashed API keys (384-bit entropy) with role re-verification on every request and optional rotation overlap up to 1 hour.' },
  { icon: LockKeyhole, title: 'Organization & Scope Isolation', text: 'Private procurement records are scoped by organization membership and company eligibility. Platform administration and payment-gateway operations are strictly separated from workspace API keys.' },
  { icon: Activity, title: 'Rate Limiting and Abuse Controls', text: 'API throttling, strict validation pipes, request body limits, CORS allowlists, signed carrier/billing webhooks, and private, no-store cache headers protect every authenticated surface.' },
  { icon: ServerCog, title: 'Session-Only Sensitive Controls', text: 'Credential management (/private/api-keys, /private/admin/api-keys) and document legal holds (/private/document-holds) require an interactive bearer session rather than an integration key.' },
  { icon: FileCheck2, title: 'Audit Checkpoints & Traceability', text: 'Operational events, login history, key lifecycle changes, dispute revisions, document versions, and checksum audit checkpoints create verifiable operational records.' },
  { icon: ShieldCheck, title: 'Responsible Disclosure', text: 'Report suspected vulnerabilities privately to security@indnet.in with reproduction steps and any X-Request-Id header. Only release version 2.0.x receives active security fixes.' },
];

const checklist = [
  'Production JWT secrets must be configured through environment variables.',
  'OAuth sign-in is enabled for Google, GitHub and Microsoft with verified provider credentials.',
  'Payment providers are shown only when live configuration exists; Razorpay (and PayU where configured) checkout is limited to subscription billing.',
  'Marketplace product payments are cash-on-delivery or paid directly to the seller; the platform never holds product funds.',
  'Public pages expose marketing-safe company fields only; KYC documents, legal holds, drafts and bank details stay private.',
  'Workspace webhooks are opt-in, tenant-scoped, and stop delivering when disabled or consent is revoked.',
  'Workspace pages are excluded from public search indexing and private API access requires authenticated, authorized credentials.',
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white">Security</h1>
          <p className="text-base text-white/80">Last updated: December 26, 2026 · Private procurement data, protected by layered v2.0.0 controls.</p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="mx-auto max-w-5xl">
            <div className="mb-6 content-card p-6 rounded-2xl bg-white shadow-sm">
              <h2 className="mb-2 text-lg font-bold text-text">Security Posture</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-text-muted">
                IndNetGlobal is designed for B2B teams that need public supplier discovery and private operational control in the same platform. Security is applied across identity, organization scoping, request validation, auditability, and deployment configuration.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {controls.map((item) => (
                <div key={item.title} className="content-card p-6 rounded-2xl bg-white shadow-sm hover:shadow-md transition-shadow duration-200">
                  <item.icon className="mb-4 h-5 w-5 text-blue-600" />
                  <h2 className="mb-2 text-sm font-bold text-text">{item.title}</h2>
                  <p className="text-sm leading-relaxed text-text-muted">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 content-card p-6 rounded-2xl bg-white shadow-sm">
              <h2 className="mb-4 text-base font-bold text-text border-b border-slate-100 pb-2">Deployment Checklist</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {checklist.map((item) => (
                  <div key={item} className="flex items-start gap-3 rounded-2xl border border-slate-150 bg-slate-50/50 p-4 shadow-sm hover:border-slate-350 hover:shadow-md transition-all duration-200">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <p className="text-sm leading-relaxed text-text-muted">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
