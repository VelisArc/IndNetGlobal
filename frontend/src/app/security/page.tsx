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
  { icon: KeyRound, title: 'Account Protection', text: 'JWT authentication, refresh token handling, password policy checks, session revocation, device records, and optional two-factor authentication support secure user access.' },
  { icon: LockKeyhole, title: 'Organization Isolation', text: 'Private procurement records are scoped by organization membership and authorization checks so sensitive BOM, inquiry, quote, approval, and document data stays controlled.' },
  { icon: Activity, title: 'Rate Limiting and Abuse Controls', text: 'API throttling, validation pipes, request body limits, CORS allowlists, and structured exception handling reduce abuse and noisy failure modes.' },
  { icon: ServerCog, title: 'Secure Web Defaults', text: 'Security headers, content-type protection, frame blocking, referrer limits, permissions policy, upload cache rules, and production secret validation are enabled by default.' },
  { icon: FileCheck2, title: 'Audit and Traceability', text: 'Operational events, login history, suspicious activity signals, approvals, documents, and account actions are designed to leave traceable records for business review.' },
  { icon: ShieldCheck, title: 'Responsible Data Handling', text: 'The platform separates public marketplace information from private workspace data and avoids publishing sensitive business records without user intent.' },
];

const checklist = [
  'Production JWT secrets must be configured through environment variables.',
  'OAuth sign-in is enabled for Google, GitHub and Microsoft with verified provider credentials.',
  'Payment providers are shown only when live configuration exists; Razorpay checkout is limited to subscription billing.',
  'Marketplace product payments are cash-on-delivery or paid directly to the seller; the platform never holds product funds.',
  'Public pages expose marketing-safe company fields only; KYC documents, drafts and bank details stay private.',
  'Workspace pages are excluded from public search indexing.',
  'Private API access requires authenticated and authorized users.',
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
          <p className="text-base text-white/80">Private procurement data, protected by layered controls.</p>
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
