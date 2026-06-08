import type { Metadata } from 'next';
import { Scale } from 'lucide-react';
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
    <div className="min-h-screen bg-surface-muted">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="w-12 h-12 bg-white/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <Scale className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-3">Terms of Service</h1>
          <p className="text-base text-white/80">Last updated: June 5, 2026</p>
        </div>
      </section>
      <section className="section-compact">
        <div className="page-shell">
          <div className="content-card p-5 max-w-4xl mx-auto">
            <p className="text-sm text-text-muted mb-6 leading-relaxed">
              Please read these Terms of Service carefully before using IndNetGlobal. They define responsibilities across marketplace discovery, private procurement, documents, account access, and platform security.
            </p>
            <div className="grid md:grid-cols-2 gap-x-8 gap-y-6">
              {sections.map((s) => (
                <div key={s.title}>
                  <h2 className="text-base font-semibold text-text mb-2">{s.title}</h2>
                  <p className="text-sm text-text-muted leading-relaxed">{s.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
