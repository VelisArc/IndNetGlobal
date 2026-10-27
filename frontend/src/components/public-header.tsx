'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, MessageSquareText, Search, X } from 'lucide-react';
import { Button } from './ui/button';
import { useAuthStore } from '@/stores/auth-store';
import { FeedbackReportModal } from './feedback-report-modal';

const navLinks = [
  { href: '/search', label: 'Marketplace' },
  { href: '/categories', label: 'Categories' },
  { href: '/supplier-network', label: 'Suppliers' },
  { href: '/procurement', label: 'Procurement' },
  { href: '/geo-commerce', label: 'Geo Commerce' },
  { href: '/pricing', label: 'Pricing' },
];

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const { isAuthenticated, loadUser } = useAuthStore();
  const pathname = usePathname();

  React.useEffect(() => {
    loadUser();
    window.addEventListener('indnet-auth-changed', loadUser);
    return () => window.removeEventListener('indnet-auth-changed', loadUser);
  }, [loadUser]);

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
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white">
      <div className="page-shell">
        <div className="flex h-16 sm:h-18 items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex items-center gap-2.5 group min-w-0">
            <img src="/logo.png" alt="IndNetGlobal Logo" className="h-8 w-8 sm:h-9 sm:w-9 object-contain transition-transform duration-300 group-hover:scale-105 shrink-0" />
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="block text-sm sm:text-base font-semibold text-slate-900 truncate">IndNetGlobal</span>
                <span className="inline-flex items-center rounded-none bg-amber-100 border border-amber-300 px-1.5 py-px text-[8px] font-semibold uppercase text-amber-700 shrink-0">Beta</span>
              </div>
              <span className="hidden text-[0.62rem] font-medium uppercase text-slate-500 sm:block">B2B operating network</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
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
            <Button variant="ghost" size="sm" className="hidden md:inline-flex" onClick={() => setFeedbackOpen(true)} leftIcon={<MessageSquareText className="h-3.5 w-3.5" />}>
              Help
            </Button>
            <Link href={isAuthenticated ? '/workspace' : '/login'} className="hidden sm:block">
              <Button variant="ghost" size="sm" className="font-medium hover:text-slate-900">{isAuthenticated ? 'Workspace' : 'Sign In'}</Button>
            </Link>
            <Link href={isAuthenticated ? '/workspace/products' : '/register'}>
              <Button size="sm" className="font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-none" rightIcon={<ArrowRight className="h-4 w-4" />}>{isAuthenticated ? 'Manage Products' : 'Get Started'}</Button>
            </Link>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-none p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <>
          <div
            className="fixed inset-0 top-16 sm:top-18 bg-slate-900/40 z-40 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-0 top-16 sm:top-18 z-50 border-b border-slate-200 bg-white shadow-lg lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto">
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
