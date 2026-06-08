import type { Metadata } from 'next';
import { Database, Lock, Shield } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Read how IndNetGlobal collects, uses, protects, and retains personal data, business profile data, procurement records, documents, and platform activity.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy - IndNetGlobal',
    description: 'How IndNetGlobal collects, uses, and protects your data.',
    url: '/privacy',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Data We Collect',
    content:
      'We collect account details, organization profile information, supplier and buyer records, product inquiries, quote metadata, messages, uploaded documents, audit events, device/session data, and limited usage telemetry needed to operate and secure the platform.',
  },
  {
    title: 'How Data Is Used',
    content:
      'Data is used to authenticate users, maintain company workspaces, support supplier discovery, route product inquiries and quote proposals, generate audit logs, enforce permissions, detect abuse, improve reliability, and comply with legal obligations.',
  },
  {
    title: 'Public vs Private Data',
    content:
      'Public marketplace profile data is separated from private procurement data. BOMs, quotes, approvals, internal documents, chat records, supplier notes, budgets, and audit trails are scoped to the authorized organization workspace.',
  },
  {
    title: 'Sharing and Processors',
    content:
      'We do not sell personal data. We share information only with authorized users, counterparties selected by your organization, infrastructure providers, payment processors, email providers, legal advisors, or authorities when required by law.',
  },
  {
    title: 'Security Controls',
    content:
      'We use role-based access control, session validation, audit logging, transport security, request validation, rate limiting, secure password hashing, and restricted document access to reduce unauthorized access risk.',
  },
  {
    title: 'Retention',
    content:
      'Records are retained while accounts or workspaces remain active, or longer where contracts, tax, audit, dispute, security, or legal requirements apply. Deleted workspace data is removed or anonymized according to operational retention needs.',
  },
  {
    title: 'Your Rights',
    content:
      'Depending on applicable law, authorized users may request access, correction, export, restriction, deletion, or objection. Organization administrators may manage many records directly from the workspace.',
  },
  {
    title: 'Contact',
    content:
      'For privacy requests, security concerns, or data processing questions, contact privacy@indnetglobal.com. We may verify requester identity and authority before acting on a request.',
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <PublicHeader />
      <section className="border-b border-slate-200 bg-slate-950 py-14 text-white">
        <div className="page-shell">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 border border-white/20 px-3 py-1 text-[0.68rem] font-black uppercase tracking-wider text-white">
              <Shield className="h-3.5 w-3.5" />
              Privacy Policy
            </span>
            <h1 className="mt-5 text-4xl font-black tracking-tight lg:text-5xl">
              Clear rules for personal data, company data, and procurement records.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Last updated: June 5, 2026. This policy explains how IndNetGlobal handles data across public marketplace discovery and private company workspaces.
            </p>
          </div>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="border border-slate-200 bg-slate-50 p-5">
                <Lock className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">Private Workspace Boundary</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Public supplier discovery and private procurement intelligence are intentionally separated.
                </p>
              </div>
              <div className="border border-slate-200 bg-white p-5">
                <Database className="h-6 w-6 text-slate-900" />
                <h2 className="mt-4 text-lg font-black">Operational Data</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Product inquiries, quotes, approvals, documents, messages, and audit events stay governed by organization permissions.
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
