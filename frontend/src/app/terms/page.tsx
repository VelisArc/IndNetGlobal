import type { Metadata } from 'next';
import { Scale, FileText, Gavel, Shield, AlertTriangle, Ban } from 'lucide-react';
import Link from 'next/link';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Review IndNetGlobal terms for account access, public supplier listings, private procurement data, payments, API use, security responsibilities, and platform use. Includes arbitration, DMCA, and governing law.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    title: 'Terms of Service - IndNetGlobal',
    description: 'IndNetGlobal platform terms and conditions for B2B users, including API terms, DMCA, and arbitration.',
    url: '/terms',
    type: 'website',
  },
};

const sections = [
  {
    title: 'Acceptance of Terms',
    content: 'By accessing or using IndNetGlobal, you agree to these Terms of Service and our Privacy Policy. If you use the platform for an organization, you confirm that you are authorized to accept these terms for that organization. If you do not agree, do not use the platform.',
  },
  {
    title: 'Accounts and Access',
    content: 'You must provide accurate account and organization information, protect credentials, maintain current user permissions, and notify us immediately of suspected unauthorized access. Users must be at least 18 years old. Accounts registered by automated methods are prohibited. Each user must have a unique account; shared credentials are not permitted.',
  },
  {
    title: 'Platform Role',
    content: 'IndNetGlobal provides B2B supplier discovery, marketplace listings, private procurement tools, documents, communications, and operational records. Business deals, contracts, pricing, taxes, delivery, product quality, warranties, and regulatory compliance obligations remain strictly between the buyer and supplier. IndNetGlobal is not a party to any transaction between users.',
  },
  {
    title: 'User Conduct',
    content: 'Users may not: submit false or misleading information, impersonate another person or organization, infringe intellectual property rights, upload malicious files or code, scrape protected services, bypass access controls, engage in bid rigging or price fixing, submit fake inquiries or quotes, harass other users, or use the platform for any unlawful activity. Violation may result in immediate account suspension.',
  },
  {
    title: 'Verification and Due Diligence',
    content: 'Verification indicators (badges, scores, ratings) are based on submitted data, documents, automated system checks, and manual review processes. They support commercial diligence but do not replace independent business, legal, financial, product quality, regulatory, and compliance checks. IndNetGlobal does not guaranty the accuracy, reliability, or completeness of any supplier or buyer representation.',
  },
  {
    title: 'Intellectual Property',
    content: 'IndNetGlobal owns the platform, brand name, logo, software, design, trade dress, and related intellectual property. Users retain ownership of content they submit (product listings, company profiles, documents) and grant IndNetGlobal a non-exclusive, worldwide, royalty-free license to host, store, process, display, transmit, and archive that content as necessary to provide the service. This license ends when the content is deleted, subject to technical and legal retention requirements.',
  },
  {
    title: 'Data and Confidentiality',
    content: 'Organizations are responsible for the accuracy, legality, permissions, classification, and security of data they submit. Public listing data is visible to all platform users. Private workspace data (BOMs, quotes, documents, approvals) is protected by organization-level access controls. Users must not share confidential information unless authorized. IndNetGlobal implements platform controls to separate public and private data boundaries.',
  },
  {
    title: 'API Terms',
    content: 'Access to platform APIs is governed by role-derived scopes, rate limits, authentication rules, and versioning. Send one credential per request (Authorization: Bearer or x-api-key, never both). Workspace and platform API keys are stored hashed, checked against the owner’s current role on every request, and may be rotated with optional overlap up to 3,600 seconds. API key management and document legal holds require an interactive bearer session. Downloaded .pem key files encode the bearer credential in Base64 and are not encrypted; treat them as secrets. IndNetGlobal may deprecate API versions with 90 days notice. Reverse engineering or circumventing API security controls is prohibited.',
  },
  {
    title: 'Beta Features',
    content: 'Beta, preview, or early access features are provided as-is for evaluation. They may contain bugs, limited support, reduced SLAs, and may change or be discontinued without notice. Feedback submitted about beta features may be used without obligation to the submitter.',
  },
  {
    title: 'Company and Personal Accounts',
    content: 'A personal account can discover products, buy listed items, send inquiries and connect with companies. Company-only modules (procurement, inventory, products, API keys and company insight) unlock only after a complete Business Identity is saved: company name, business email and phone, company type, nature of establishment, founded year, employee and revenue ranges, logo, headquarters coordinates and description. A company registration creates organization-wide records, so the person registering it must be authorized to do so. Personal contact details remain separate from public company contact details and are shown only as described in the Privacy Policy.',
  },
  {
    title: 'Marketplace Purchases and Direct Payments',
    content: 'Marketplace product purchases are settled outside the platform payment gateway. Cash on delivery is the default method. If a seller publishes a UPI id or payment link, a buyer may pay the seller directly; the seller confirms receipt before fulfilment. IndNetGlobal does not hold, process, verify or guarantee product payments, is not the merchant of record for marketplace products, and does not guarantee that a seller’s published payment details are correct. Sellers must keep payment details accurate and are responsible for refunds of payments they receive. Subscription plan billing is processed by Razorpay and is separate from marketplace purchases.',
  },
  {
    title: 'Shipping and Logistics',
    content: 'For each listing the seller chooses to ship orders itself or to use a third-party logistics partner. A self-shipping seller may charge a flat shipping fee shown at checkout. For partner shipping, the seller requests a logistics partner, the partner quotes based on pickup and delivery locations, and the accepted quote is added to the order total before payment. The seller and the logistics partner are responsible for pickup, carriage, tracking, delivery and any transit damage or delay. IndNetGlobal records the quote, provider and tracking information but does not act as carrier, freight forwarder or insurer.',
  },
  {
    title: 'Subscriptions and Payments',
    content: 'Paid plans, billing cycles, applicable taxes (GST, VAT), auto-renewals, payment methods, and plan limits are described at purchase or in the applicable order form. Subscription payment is due in advance. Late payments may result in service suspension. Subscription fees are non-refundable except as expressly stated in the Refund Policy. Subscription payments are processed by Razorpay (and PayU where configured) under their own terms; IndNetGlobal does not store full payment instrument details. Marketplace product payments follow the direct-settlement section above.',
  },
  {
    title: 'Suspension and Termination',
    content: 'We may suspend or restrict access immediately for: security risk, non-payment, policy violation, suspected fraud, unlawful activity, IP infringement claim, or material breach. Users may close accounts from workspace settings. Upon termination: access ceases, data is retained per Privacy Policy retention schedule, and outstanding fees become immediately due.',
  },
  {
    title: 'DMCA / Copyright Infringement',
    content: 'We respect intellectual property rights and respond to valid DMCA takedown notices. If you believe content on our platform infringes your copyright, submit a notice to copyright@indnet.in including: (a) identification of the copyrighted work, (b) the allegedly infringing URL, (c) your contact information, (d) a statement of good faith belief, and (e) your electronic or physical signature. We will process valid notices and may terminate repeat infringers.',
  },
  {
    title: 'Export Compliance',
    content: 'Users must comply with all applicable export control and sanctions laws, including those of India, the United States, and the European Union. The platform may not be used for, by, or on behalf of sanctioned entities, countries, or prohibited end users. Uploading controlled technical data without proper authorization is prohibited.',
  },
  {
    title: 'Dispute Resolution and Arbitration',
    content: 'Any dispute arising from these terms shall first be attempted to be resolved through informal negotiation. If unresolved within 30 days, disputes shall be finally settled by binding arbitration administered by the Mumbai Centre for International Arbitration (MCIA) in accordance with its rules. The arbitration shall be conducted in English in Mumbai, India. The award shall be final and binding. Neither party may consolidate claims or participate in class action arbitration.',
  },
  {
    title: 'Class Action Waiver',
    content: 'To the maximum extent permitted by law, all claims must be brought in the parties individual capacity and not as a plaintiff or class member in any class, consolidated, or representative action. This waiver applies to arbitration and court proceedings.',
  },
  {
    title: 'Limitation of Liability',
    content: 'To the maximum extent permitted by applicable law, in no event shall IndNetGlobal, its affiliates, officers, or employees be liable for any indirect, incidental, special, consequential, or punitive damages, including but not limited to loss of profits, data, business opportunity, or goodwill, arising out of or related to platform use, even if advised of the possibility of such damages. Our total aggregate liability shall not exceed the fees paid by you in the 12 months preceding the claim.',
  },
  {
    title: 'Disclaimer of Warranties',
    content: 'The platform and all content are provided on an as-is and as-available basis without warranties of any kind, either express or implied, including merchantability, fitness for a particular purpose, title, non-infringement, or accuracy. We do not warrant uninterrupted or error-free operation, that defects will be corrected, or that the platform is free of viruses or harmful components.',
  },
  {
    title: 'Indemnification',
    content: 'You agree to indemnify, defend, and hold harmless IndNetGlobal, its affiliates, and their respective officers, directors, employees, and agents from any claims, damages, losses, liabilities, costs, and expenses (including legal fees) arising from: (a) your use of the platform, (b) your violation of these terms, (c) your infringement of any third-party right, or (d) content you submit or transmit through the platform.',
  },
  {
    title: 'Force Majeure',
    content: 'IndNetGlobal shall not be liable for any failure or delay in performance caused by events beyond its reasonable control, including but not limited to: acts of God, natural disasters, war, terrorism, civil unrest, government actions, pandemics, cyberattacks, internet outages, power failures, or failure of third-party infrastructure.',
  },
  {
    title: 'Governing Law and Jurisdiction',
    content: 'These terms are governed by the laws of India. Subject to the arbitration clause above, courts in Mumbai, Maharashtra, India shall have exclusive jurisdiction. The United Nations Convention on Contracts for the International Sale of Goods (CISG) does not apply.',
  },
  {
    title: 'Entire Agreement',
    content: 'These terms, together with the Privacy Policy, Cookie Policy, and any applicable order forms, constitute the entire agreement between you and IndNetGlobal regarding platform use and supersede any prior agreements or understandings.',
  },
  {
    title: 'Severability and Waiver',
    content: 'If any provision of these terms is held invalid or unenforceable, the remaining provisions shall remain in full force and effect. Failure to enforce any right or provision does not constitute a waiver of that right or provision.',
  },
  {
    title: 'Updates',
    content: 'We may update these terms to reflect platform, legal, security, or operational changes. Material changes will be communicated through platform notifications or email at least 30 days before taking effect. Continued use after an update means you accept the revised terms. If you do not agree, you may close your account before the changes take effect.',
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
            Last updated: December 26, 2026. Review IndNetGlobal terms for account access, public supplier listings, private procurement data, marketplace payments, shipping, subscriptions, API use, security responsibilities, and platform use.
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
                  These terms govern account access, platform roles, subscription billing, API usage, and user responsibilities on the IndNetGlobal platform.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <FileText className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Compliance & Use</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Users are expected to comply with local laws, export controls, and protect their organization credentials. See also our{' '}
                  <Link href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link> and{' '}
                  <Link href="/cookie-policy" className="text-blue-600 hover:underline">Cookie Policy</Link>.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <Gavel className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Arbitration & Governing Law</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Disputes resolved through MCIA arbitration in Mumbai, India. Governed by Indian law. Class action waiver applies.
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
