import type { Metadata } from 'next';
import { Cookie, Shield, Settings, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description:
    'Learn how IndNetGlobal uses cookies, pixels, and local storage to operate, secure, and improve the B2B platform experience.',
  alternates: {
    canonical: '/cookie-policy',
  },
  openGraph: {
    title: 'Cookie Policy - IndNetGlobal',
    description: 'How IndNetGlobal uses cookies for platform operation, security, and analytics.',
    url: '/cookie-policy',
    type: 'website',
  },
};

const sections = [
  {
    title: 'What Are Cookies',
    content:
      'Cookies are small text files stored on your device by your web browser. They help websites function properly, remember preferences and enable secure logins. We also use browser storage (localStorage and sessionStorage) for workspace preferences and temporary form drafts.',
  },
  {
    title: 'Essential Cookies',
    content:
      'These cookies are necessary for the platform to function. They enable core features like secure authentication, session management, CSRF protection, API request validation, and workspace access. Without these, the platform cannot operate. Essential cookies do not track activity across external sites.',
  },
  {
    title: 'Authentication Cookies',
    content:
      'JWT-based authentication tokens, refresh token identifiers, and session cookies are set when you log in. These secure your account and maintain your session during platform use. They are marked HttpOnly and Secure where possible and are cleared on logout.',
  },
  {
    title: 'Preference Cookies',
    content:
      'These store your platform preferences such as language, theme selection, pagination settings, default workspace, notification preferences, and recently viewed suppliers. They improve your experience by remembering your choices between visits.',
  },
  {
    title: 'Analytics and Advertising',
    content:
      'We do not currently set advertising cookies, cross-site tracking pixels or third-party analytics cookies. Platform usage is measured through aggregate server-side logs and internal workspace analytics. If optional analytics are introduced, this policy and the consent choices will be updated before they are enabled.',
  },
  {
    title: 'Third-Party Services',
    content:
      'Subscription checkout scripts (Razorpay, and PayU where configured) load only when you start a subscription purchase. Map views request tiles from OpenStreetMap without setting IndNetGlobal tracking cookies. Edge routing and security infrastructure (Cloudflare) may set strictly necessary network/security cookies. Product purchases do not load a payment-gateway checkout: cash-on-delivery and seller-direct online payments happen outside the platform.',
  },
  {
    title: 'Cookie Duration',
    content:
      'Session cookies expire when you close your browser. Persistent authentication and preference storage remains until it expires (up to 12 months) or you clear it. Access-token and refresh-token lifetimes are configured by the platform and are cleared on logout.',
  },
  {
    title: 'Your Choices',
    content:
      'Essential cookies and browser storage cannot be disabled without affecting platform functionality. You can clear non-essential browser storage and cookies through your browser settings. Blocking all storage will limit platform features, particularly authentication, drafts and workspace access.',
  },
  {
    title: 'Policy Updates',
    content:
      'We may update this Cookie Policy to reflect changes in technology, legal requirements, or platform features. Material changes will be communicated through platform notifications or email. Continued use after changes take effect constitutes acceptance of the updated policy.',
  },
  {
    title: 'Contact',
    content:
      'For questions about our use of cookies and similar technologies, contact our privacy team at privacy@indnet.in or review our Privacy Policy for more information about data handling practices.',
  },
];

const cookieTypes = [
  { name: 'Essential / Strictly Necessary', purpose: 'Authentication, session management, CSRF protection, security checks', duration: 'Session to 24 hours', example: 'session_id, csrf_token, auth_token' },
  { name: 'Preference / Functionality', purpose: 'Theme, language, pagination, recent activity, notification settings, form drafts', duration: 'Up to 12 months', example: 'theme, locale, indnet_account_kind, draft' },
  { name: 'Third-Party / Payment', purpose: 'Razorpay / PayU subscription checkout session only (not used for product purchases)', duration: 'Session to 30 days', example: 'razorpay_session, checkout_id' },
];

export default function CookiePolicyPage() {
  return (
    <div className="min-h-screen bg-surface-muted text-slate-900">
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 shadow-inner">
            <Cookie className="h-6 w-6 text-white" />
          </div>
          <h1 className="mb-3 text-4xl font-bold text-white tracking-tight lg:text-5xl">Cookie Policy</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto leading-relaxed">
            Last updated: December 26, 2026. This policy explains how IndNetGlobal uses cookies and browser storage for authentication, preferences and subscription checkout.
          </p>
        </div>
      </section>

      <section className="section-compact">
        <div className="page-shell">
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-4">
              <div className="content-card p-6 bg-slate-50/50 rounded-2xl">
                <Settings className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Cookie Management</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  You can clear cookies and browser storage through your browser settings.
                </p>
              </div>
              <div className="content-card p-6 bg-white rounded-2xl shadow-sm">
                <ExternalLink className="h-6 w-6 text-blue-600" />
                <h2 className="mt-4 text-lg font-bold text-slate-900">Related Policies</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  <Link href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link> and{' '}
                  <Link href="/terms" className="text-blue-600 hover:underline">Terms of Service</Link> provide additional context about data handling on the platform.
                </p>
              </div>
            </div>

            <div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm mb-6">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-4 py-3 text-left font-bold text-slate-900 text-xs uppercase tracking-wider">Cookie Type</th>
                      <th className="px-4 py-3 text-left font-bold text-slate-900 text-xs uppercase tracking-wider">Purpose</th>
                      <th className="px-4 py-3 text-left font-bold text-slate-900 text-xs uppercase tracking-wider">Duration</th>
                      <th className="px-4 py-3 text-left font-bold text-slate-900 text-xs uppercase tracking-wider">Examples</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cookieTypes.map((cookie) => (
                      <tr key={cookie.name} className="border-b border-slate-100 last:border-b-0">
                        <td className="px-4 py-3 font-medium text-slate-900">{cookie.name}</td>
                        <td className="px-4 py-3 text-slate-600">{cookie.purpose}</td>
                        <td className="px-4 py-3 text-slate-600">{cookie.duration}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{cookie.example}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
