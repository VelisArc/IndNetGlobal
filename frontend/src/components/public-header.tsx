'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  ChevronDown,
  Menu,
  MessageSquareText,
  Search,
  X,
} from 'lucide-react';
import { Button } from './ui/button';
import { useAuthStore } from '@/stores/auth-store';
import { FeedbackReportModal } from './feedback-report-modal';

const navLinks = [
  { href: '/search', label: 'Marketplace' },
  { href: '/supplier-network', label: 'Suppliers' },
  { href: '/procurement', label: 'Procurement' },
  { href: '/geo-commerce', label: 'Geo Commerce' },
  { href: '/pricing', label: 'Pricing' },
];

// The top bar mirrors the platform map on the home page, so every capability
// is one click away instead of being discoverable only after sign-in.
const platformGroups = [
  {
    title: 'Discover & qualify',
    links: [
      { href: '/search', label: 'Marketplace search' },
      { href: '/categories', label: 'Categories' },
      { href: '/supplier-network', label: 'Supplier network' },
      { href: '/geo-commerce', label: 'Geo commerce map' },
      { href: '/workspace/verification', label: 'Company verification' },
    ],
  },
  {
    title: 'Source & connect',
    links: [
      { href: '/workspace/connections', label: 'Product & company connections' },
      { href: '/workspace/rfqs', label: 'Sourcing requests' },
      { href: '/workspace/inquiries', label: 'Product inquiries' },
      { href: '/workspace/quotes', label: 'Quotes & comparison' },
      { href: '/workspace/chat', label: 'Messages' },
    ],
  },
  {
    title: 'Procure & deliver',
    links: [
      { href: '/workspace/products', label: 'Products & BOM' },
      { href: '/workspace/approvals', label: 'Approvals' },
      { href: '/workspace/orders', label: 'Purchase orders' },
      { href: '/workspace/payments', label: 'Payments' },
      { href: '/workspace/documents', label: 'Documents' },
    ],
  },
  {
    title: 'Operate & govern',
    links: [
      { href: '/workspace/team', label: 'Team & roles' },
      { href: '/workspace/audit', label: 'Audit log' },
      { href: '/workspace/analytics', label: 'Analytics' },
      { href: '/workspace/assistant', label: 'AI assistant' },
      { href: '/workspace/api-keys', label: 'API keys' },
      { href: '/workspace/subscriptions', label: 'Plans & billing' },
    ],
  },
];

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [platformOpen, setPlatformOpen] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const { isAuthenticated, loadUser } = useAuthStore();
  const pathname = usePathname();

  React.useEffect(() => {
    loadUser();
    window.addEventListener('indnet-auth-changed', loadUser);
    return () => window.removeEventListener('indnet-auth-changed', loadUser);
  }, [loadUser]);

  React.useEffect(() => {
    setPlatformOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!platformOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlatformOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [platformOpen]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  return (
    <header
      className="sticky top-0 z-50 border-b border-slate-200 bg-white"
      onMouseLeave={() => setPlatformOpen(false)}
    >
      <div className="page-shell">
        <div className="flex h-16 sm:h-18 items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 group min-w-0">
            <img src="/brand-logo-256.png" alt="IndNetGlobal Logo" className="h-8 w-8 sm:h-9 sm:w-9 object-contain transition-transform duration-300 group-hover:scale-105 shrink-0" />
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="block text-sm sm:text-base font-semibold text-slate-900 truncate">IndNetGlobal</span>
                <span className="hidden sm:inline-flex items-center rounded-none bg-amber-100 border border-amber-300 px-1.5 py-px text-[8px] font-semibold uppercase text-amber-700 shrink-0">Beta</span>
              </div>
              <span className="hidden text-[0.62rem] font-medium uppercase text-slate-500 sm:block">B2B operating network</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-0.5 xl:flex">
            <div
              className="relative"
              onMouseEnter={() => setPlatformOpen(true)}
            >
              <button
                type="button"
                onClick={() => setPlatformOpen((open) => !open)}
                aria-expanded={platformOpen}
                aria-haspopup="true"
                className={`flex items-center gap-1 rounded-none px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  platformOpen
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                Platform
                <ChevronDown
                  className={`h-3.5 w-3.5 ${platformOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
            {navLinks.map((link) => {
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`rounded-none px-3.5 py-2 text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/search"
              className="hidden items-center gap-2 rounded-none border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 transition-all duration-150 hover:border-slate-400 hover:text-slate-900 md:flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Search</span>
            </Link>
            <div className="hidden xl:flex">
              <Button variant="ghost" size="sm" className="font-medium" onClick={() => setFeedbackOpen(true)} leftIcon={<MessageSquareText className="h-3.5 w-3.5" />}>
                Help
              </Button>
            </div>
            <Link href={isAuthenticated ? '/workspace' : '/login'} className="hidden sm:block">
              <Button variant="ghost" size="sm" className="font-medium hover:text-slate-900">{isAuthenticated ? 'Workspace' : 'Sign In'}</Button>
            </Link>
            <Link href={isAuthenticated ? '/workspace/products' : '/register'} className="shrink-0">
              <Button size="sm" className="whitespace-nowrap font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-none px-2.5 sm:px-3" rightIcon={<ArrowRight className="h-4 w-4 shrink-0" />}>{isAuthenticated ? 'Manage Products' : 'Get Started'}</Button>
            </Link>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-none p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 xl:hidden"
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {platformOpen && (
        <div className="absolute inset-x-0 top-full hidden border-t border-slate-200 bg-white shadow-lg xl:block">
          <div className="page-shell py-6">
            <div className="grid gap-4 lg:grid-cols-[repeat(4,minmax(0,1fr))_240px] xl:gap-6 xl:grid-cols-[repeat(4,minmax(0,1fr))_280px]">
              {platformGroups.map((group) => (
                <div key={group.title}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {group.title}
                  </p>
                  <ul className="mt-3 space-y-0.5">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={() => setPlatformOpen(false)}
                          className="block px-2 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="border border-slate-200 bg-slate-50 p-5">
                <p className="text-sm font-semibold text-slate-900">
                  One workspace for every sourcing step.
                </p>
                <p className="mt-2 text-xs font-medium leading-5 text-slate-600">
                  Free to start. Premium unlocks unlimited inquiries, analytics
                  and API access. Enterprise is arranged with our team.
                </p>
                <Link
                  href="/register"
                  onClick={() => setPlatformOpen(false)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  Create free workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/pricing"
                  onClick={() => setPlatformOpen(false)}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-900"
                >
                  Compare plans
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {mobileOpen && (
        <>
          <div
            className="fixed inset-0 top-16 sm:top-18 bg-slate-900/40 z-40 xl:hidden"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-0 top-16 sm:top-18 z-50 border-b border-slate-200 bg-white shadow-lg xl:hidden max-h-[calc(100vh-4rem)] overflow-y-auto">
            <div className="px-4 py-4 sm:px-6">
              <div className="grid gap-1">
                {navLinks.map((link) => {
                  const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
                  return (
                    <Link
                      key={link.label}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-none px-3 py-3 text-base font-medium min-h-[44px] flex items-center ${
                        isActive
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {link.label}
                    </Link>
                  );
                })}
                <div className="mt-2 border-t border-slate-200 pt-3">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Platform
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-x-2">
                    {platformGroups.flatMap((group) => group.links).map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setMobileOpen(false)}
                        className="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                </div>
                <button type="button" onClick={() => { setMobileOpen(false); setFeedbackOpen(true); }} className="flex min-h-[44px] items-center gap-2 px-3 py-3 text-left text-base font-medium text-slate-700 hover:bg-slate-100">
                  <MessageSquareText className="h-4 w-4" /> Report a problem / account access
                </button>
                <div className="my-2 border-t border-slate-200" />
                <Link
                  href={isAuthenticated ? '/workspace' : '/login'}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-none px-3 py-3 text-base font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 min-h-[44px] flex items-center sm:hidden"
                >
                  {isAuthenticated ? 'Open Workspace' : 'Sign In'}
                </Link>
                <Link
                  href={isAuthenticated ? '/workspace/products' : '/register'}
                  onClick={() => setMobileOpen(false)}
                  className="sm:hidden"
                >
                  <Button size="sm" className="w-full font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-none mt-1" rightIcon={<ArrowRight className="h-4 w-4" />}>
                    {isAuthenticated ? 'Manage Products' : 'Get Started'}
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
      <FeedbackReportModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </header>
  );
}
