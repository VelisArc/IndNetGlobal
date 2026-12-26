import type { Metadata } from 'next';
import { Database, Lock, Shield, Globe, Users, Bell, Eye } from 'lucide-react';
import Link from 'next/link';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Read how IndNetGlobal collects, uses, protects, and retains personal data, business profile data, procurement records, documents, and platform activity. Includes GDPR, CCPA, and DPDP compliance.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy - IndNetGlobal',
    description: 'How IndNetGlobal collects, uses, and protects your data across jurisdictions.',
    url: '/privacy',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Data We Collect',
    content:
      'We collect account details (name, email, phone, role, postal address), organization profile information (company name, address, coordinates, GSTIN, PAN, business registration, business email and phone), seller-published payment details (UPI id, payment link, payment instructions), supplier and buyer records, product catalogs, marketplace orders, cash-on-delivery records, shipping quotes and pickup/delivery locations, inquiries, quote metadata, messages, uploaded documents, audit events, device/session data, IP addresses, browser fingerprint signals for fraud prevention, and limited usage telemetry needed to operate and secure the platform.',
  },
  {
    title: 'How Data Is Used',
    content:
      'Data is used to authenticate users, maintain company workspaces, support supplier discovery, route product inquiries and quote proposals, generate audit logs, enforce permissions, detect and prevent abuse, comply with legal obligations, improve reliability, and communicate platform updates. We do not use personal data for automated decision-making or profiling that produces legal effects.',
  },
  {
    title: 'Marketplace Payments',
    content:
      'For product purchases, cash on delivery is settled directly on delivery. If a buyer chooses online payment, the buyer pays the seller directly using the UPI id or payment link the seller publishes; IndNetGlobal records the order, the seller-published payment details and the seller’s confirmation, but does not process or hold those funds. Subscription plan payments are processed by Razorpay. Sellers are responsible for the accuracy of their payment details and for refunds of product payments they receive.',
  },
  {
    title: 'Public vs Private Data',
    content:
      'Public marketplace profile data is separated from private procurement data. BOMs, quotes, approvals, internal documents, chat records, supplier notes, budgets, and audit trails are scoped to the authorized organization workspace and are never publicly indexed or searchable.',
  },
  {
    title: 'GDPR Compliance (EU/EEA Users)',
    content:
      'If you are located in the European Economic Area, you have additional rights under the General Data Protection Regulation (GDPR). We process your data based on: (a) consent for optional cookies and marketing, (b) contract necessity for platform services, (c) legal obligation for regulatory compliance, (d) legitimate interests for security and fraud prevention. You may request data portability, restriction of processing, and object to processing based on legitimate interests. Our Data Protection Officer can be reached at dpo@indnet.in.',
  },
  {
    title: 'CCPA Compliance (California Users)',
    content:
      'California residents have the right to know what personal information we collect, request deletion, opt out of the sale of personal information (we do not sell data), and non-discrimination for exercising these rights. To exercise your CCPA rights, contact privacy@indnet.in with your account email and specify "CCPA Request" in the subject line. We will verify your identity before processing.',
  },
  {
    title: 'DPDP Act Compliance (India)',
    content:
      'As an India-based platform, we comply with the Digital Personal Data Protection Act, 2023. Data fiduciaries and principals may exercise their rights regarding personal data processing. Grievances may be addressed to our Grievance Officer at grievance@indnet.in. We respond to all verified requests within the timelines prescribed under applicable law.',
  },
  {
    title: 'International Data Transfers',
    content:
      'Your data may be transferred to and processed in countries other than your own. When we transfer personal data from the EEA, UK, or Switzerland, we rely on adequacy decisions, Standard Contractual Clauses (SCCs), or other approved transfer mechanisms. Infrastructure providers may store data in multiple regions. We ensure equivalent protection through contractual agreements.',
  },
  {
    title: 'Third-Party Processors',
    content:
      'We engage trusted third-party service providers who process data on our behalf. These include cloud infrastructure and content delivery (Oracle Cloud and Cloudflare), email delivery (Resend), subscription billing (Razorpay, and PayU where configured), map tiles (OpenStreetMap), and error monitoring tools. Product purchases are not processed by the platform gateway: cash-on-delivery is settled on delivery, and online product payments are made directly by the buyer to the seller using the UPI id or payment link the seller publishes. Platform payment gateways are used for subscription plan billing only. Each processor is contractually bound to process data only for agreed purposes, maintain security, and comply with applicable data protection laws.',
  },
  {
    title: 'Data Retention',
    content:
      'Records are retained while accounts or workspaces remain active, or longer where contracts, tax, audit, dispute, legal holds, security, or legal requirements apply. Documents under an active legal hold cannot be purged until released from an interactive authorized session. Marketplace orders, direct-payment confirmations, refunds, and shipping quotes are retained with transaction records. Opt-in tenant-scoped workspace webhooks deliver events only to destinations configured by authorized workspace administrators and stop when disabled or revoked. Account data is retained for 90 days after account closure for recovery purposes, then anonymized or deleted within 180 days unless covered by a legal hold or statutory retention. Transaction and audit records (including audit checksum checkpoints) may be retained for 7 years to comply with Indian tax and statutory requirements.',
  },
  {
    title: 'Data Breach Notification',
    content:
      'In the event of a data breach that poses a risk to your rights and freedoms, we will notify affected users and relevant supervisory authorities within 72 hours of confirmation, as required under applicable law. Notifications will include the nature of the breach, categories of data affected, mitigation steps, and recommended actions.',
  },
  {
    title: 'Your Rights',
    content:
      'Depending on applicable law (GDPR, CCPA, DPDP Act, or others), you may request: access to your data, correction of inaccuracies, deletion (right to be forgotten), restriction of processing, data portability, objection to processing, and withdrawal of consent. Organization administrators may manage many records directly from the workspace. Submit requests to privacy@indnet.in.',
  },
  {
    title: 'Children Privacy',
    content:
      'IndNetGlobal is a B2B platform and is not directed at individuals under 18 years of age. We do not knowingly collect personal information from minors. If we become aware that a minor has provided personal data without parental consent, we will delete it promptly. If you believe a minor has submitted data, contact us immediately.',
  },
  {
    title: 'Cookies and Tracking',
    content:
      'We use essential cookies and browser storage for authentication, session security and workspace preferences. We do not use advertising cookies or sell personal information. The Razorpay checkout script loads only when you start a subscription purchase. Map tiles are requested from OpenStreetMap when you open a map. You can clear browser storage at any time, but essential authentication storage must remain for the workspace to function. See our Cookie Policy for details.',
  },
  {
    title: 'Contact and Grievance',
    content:
      'For privacy requests, security concerns, data processing questions, or complaints: (a) Email privacy@indnet.in, (b) Grievance Officer: grievance@indnet.in, (c) DPO: dpo@indnet.in. We may verify requester identity and authority before acting. We respond to all verified requests within 30 days (or shorter where required).',
  },
];

const highlights = [
  { icon: Globe, title: 'GDPR Compliant', text: 'Standard Contractual Clauses, DPO, data portability, and processing records for EU/EEA users.' },
  { icon: Eye, title: 'CCPA Ready', text: 'California residents can access, delete, and opt out. We do not sell personal information.' },
  { icon: Lock, title: 'India DPDP Act', text: 'Grievance officer, consent management, and data principal rights under Indian law.' },
  { icon: Bell, title: 'Breach Notification', text: '72-hour breach notification to authorities and affected users under applicable law.' },
  { icon: Users, title: 'Processor Controls', text: 'Contract-bound third-party processors with audit rights and data processing agreements.' },
  { icon: Database, title: 'Retention Schedule', text: 'Structured retention, anonymization, and secure deletion across all data categories.' },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <Shield className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white tracking-tight lg:text-5xl">Privacy Policy</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto leading-relaxed">
            Last updated: December 26, 2026. This policy explains how IndNetGlobal handles personal data across public marketplace discovery and private company workspaces, in compliance with GDPR, CCPA, and India DPDP Act, 2023.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="content-card p-6 bg-slate-50/50 rounded-2xl">
                <Lock className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Private Workspace Boundary</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Public supplier discovery and private procurement intelligence are intentionally separated. Workspace data is never publicly indexed.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <Database className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Operational Data</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Product inquiries, quotes, approvals, documents, messages, and audit events stay governed by organization permissions.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <Link href="/cookie-policy" className="text-blue-600 hover:underline font-medium text-sm">View our Cookie Policy</Link>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Learn how we use cookies and similar technologies for platform operation and analytics.
                </p>
              </div>
            </div>

            <div>
              <div className="grid gap-4 md:grid-cols-2 mb-6">
                {highlights.map((item) => (
                  <div key={item.title} className="content-card p-4 bg-white rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex items-center gap-3">
                      <item.icon className="h-5 w-5 shrink-0 text-blue-600" />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <p className="text-xs leading-relaxed text-slate-500 mt-0.5">{item.text}</p>
                      </div>
                    </div>
                  </div>
                ))}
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
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
