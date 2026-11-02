import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { appConfig } from '@/lib/config';

const footerSections = [
  {
    title: 'Platform',
    links: [
      { href: '/search', label: 'Marketplace' },
      { href: '/categories', label: 'Categories Hub' },
      { href: '/supplier-network', label: 'Supplier Network' },
      { href: '/procurement', label: 'Procurement OS' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Ecosystem',
    links: [
      { href: '/search', label: 'Supplier Search' },
      { href: '/track', label: 'Track Shipment' },
      { href: '/geo-commerce', label: 'Geo Commerce' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/security', label: 'Security' },
      { href: '/api-integrations', label: 'API Integrations Policy' },
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/cookie-policy', label: 'Cookies' },
      { href: '/refund', label: 'Refund Policy' },
      { href: '/shipping', label: 'Shipping Policy' },
    ],
  },
];

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 text-slate-600">
      <div className="page-shell py-12">
        <div className="mb-12 grid gap-5 p-6 lg:grid-cols-[1fr_auto] lg:items-center lg:p-8 rounded-none border border-slate-200 bg-white text-slate-900 shadow-none">
          <div>
            <p className="text-slate-500 font-extrabold uppercase tracking-wider text-[0.68rem]">{appConfig.companyName} Network</p>
            <h2 className="mt-2 max-w-2xl text-2xl font-black tracking-tight text-slate-900 leading-tight">Build a more connected, visible and resilient supply network.</h2>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center justify-center gap-2 rounded-none bg-slate-900 px-6 py-3 text-sm font-bold text-white transition-all duration-150 hover:bg-slate-800"
          >
            Create Workspace
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="mb-4 flex items-center gap-2">
              <img src="/brand-logo-256.png" alt="IndNetGlobal" className="h-9 w-9 object-contain" />
              <div>
                <span className="block font-black text-slate-900 text-base">{appConfig.appName}</span>
                <span className="text-[0.62rem] font-bold uppercase tracking-wider text-slate-500">B2B operating network</span>
              </div>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-slate-500">
              Verified suppliers, direct inquiries, private procurement workflows and real map-based geo commerce.
            </p>
          </div>
          {footerSections.map((section) => (
            <div key={section.title}>
              <h4 className="mb-4 text-xs font-black text-slate-900 uppercase tracking-widest">{section.title}</h4>
              <div className="space-y-2.5">
                {section.links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="block text-sm text-slate-500 transition-colors hover:text-slate-900"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-12 border-t border-slate-200 pt-6 text-center text-xs text-slate-400">
          &copy; {new Date().getFullYear()} {appConfig.companyName}. All rights reserved. Made in India.
        </div>
      </div>
    </footer>
  );
}
