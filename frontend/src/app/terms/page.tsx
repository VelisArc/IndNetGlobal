import type { Metadata } from 'next';
import { Scale, FileText } from 'lucide-react';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Review IndNetGlobal terms for account access, public supplier listings, private procurement data, payments, security responsibilities, and platform use.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: 'Terms of Service - IndNetGlobal',
    description: 'IndNetGlobal platform terms and conditions for B2B users.',
    url: '/terms',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Acceptance of Terms',
    content: 'By accessing or using IndNetGlobal, you agree to these Terms of Service. If you use the platform for an organization, you confirm that you are authorized to accept these terms for that organization.',
  },
  {
    title: 'Accounts and Access',
    content: 'You must provide accurate account and organization information, protect credentials, maintain current user permissions, and notify us of suspected unauthorized access. Users must be at least 18 years old.',
  },
  {
    title: 'Platform Role',
    content: 'IndNetGlobal provides B2B supplier discovery, marketplace listings, private procurement tools, documents, communications, and operational records. Business deals, contracts, pricing, taxes, delivery, and quality obligations remain between the buyer and supplier.',
  },
  {
    title: 'User Conduct',
    content: 'Users may not submit false or misleading information, impersonate another organization, infringe intellectual property, upload malicious files, scrape protected services, bypass access controls, or use the platform for unlawful activity.',
  },
  {
    title: 'Verification and Due Diligence',
    content: 'Verification indicators are based on submitted data, documents, system checks, and review processes. They support diligence but do not replace independent business, legal, financial, product, and compliance checks.',
  },
  {
    title: 'Intellectual Property',
    content: 'IndNetGlobal owns the platform, brand, software, design, and related intellectual property. Users retain ownership of content they submit and grant us a limited license to host, process, display, and transmit it as needed to provide the service.',
  },
  {
    title: 'Data and Confidentiality',
    content: 'Organizations are responsible for the accuracy, legality, permissions, and classification of data they submit. We apply platform controls to separate public listing data from private workspace records.',
  },
  {
    title: 'Subscriptions and Payments',
    content: 'Paid plans, billing cycles, taxes, renewals, payment methods, and plan limits are described at purchase or in the applicable order. Payment processors may handle transaction data under their own terms.',
  },
  {
    title: 'Suspension and Termination',
    content: 'We may suspend or restrict access for security risk, non-payment, policy violation, suspected fraud, unlawful activity, or material misuse. Users may close accounts subject to retention obligations described in the Privacy Policy.',
  },
  {
    title: 'Disclaimers and Liability',
    content: 'The platform is provided on an as-available basis. To the maximum extent permitted by law, IndNetGlobal is not liable for indirect, incidental, consequential, lost profit, or failed transaction damages.',
  },
  {
    title: 'Updates',
    content: 'We may update these terms to reflect platform, legal, security, or operational changes. Continued use after an update means you accept the revised terms.',
  },
  {
    title: 'Governing Law',
    content: 'These terms are governed by the laws of India. Courts in Mumbai, Maharashtra, India will have exclusive jurisdiction unless applicable law requires otherwise.',
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <Scale className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white tracking-tight lg:text-5xl">Terms of Service</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto leading-relaxed">
            Last updated: June 5, 2026. Review IndNetGlobal terms for account access, public supplier listings, private procurement data, payments, security responsibilities, and platform use.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="content-card p-6 bg-slate-50/50 rounded-2xl">
                <Scale className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">B2B Agreement</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  These terms govern account access, platform roles, subscription billing, and user responsibilities on the IndNetGlobal platform.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <FileText className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Compliance & Use</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Users are expected to comply with local laws and protect their organization credentials. Commercial deals are governed by direct buyer-supplier agreements.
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

