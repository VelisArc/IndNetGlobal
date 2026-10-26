'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Clock,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { LogoutConfirmModal } from '@/components/logout-confirm-modal';
import { getAvatarGradient } from '@/lib/utils';

const navGroups = [
  {
    label: 'Platform',
    items: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Governance',
    items: [
      { href: '/admin/organizations', label: 'Organizations', icon: Building2 },
      { href: '/admin/users', label: 'Users', icon: Users },
    ],
  },
  {
    label: 'Billing',
    items: [{ href: '/admin/plans', label: 'Plans', icon: CreditCard }],
  },
  {
    label: 'Configuration',
    items: [
      { href: '/admin/geo', label: 'Geo hierarchy', icon: MapPin },
      { href: '/admin/synonyms', label: 'Search synonyms', icon: Search },
    ],
  },
  {
    label: 'Security',
    items: [{ href: '/admin/audit', label: 'Audit log', icon: Clock }],
  },
];

function isItemActive(pathname: string, href: string) {
  if (href === '/admin') {
    return pathname === '/admin' || pathname === '/admin/';
  }
  return pathname === href || pathname.startsWith(href + '/');
}

export function AdminSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);

  const navigation = (mobile = false) => (
    <nav className={mobile ? 'space-y-4 p-3' : 'flex-1 space-y-5 overflow-y-auto p-3'}>
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-slate-400">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = isItemActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => mobile && setMobileOpen(false)}
                  className={`group/item relative flex items-center gap-3 rounded-none px-3 py-2 text-sm transition-all duration-150 ${
                    active
                      ? 'bg-slate-100 border-l-4 border-slate-900 font-bold text-slate-900 pl-[8px]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 border-l-4 border-transparent pl-[8px]'
                  }`}
                >
                  <item.icon
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover/item:scale-105 ${
                      active ? 'text-slate-900' : 'text-slate-400 group-hover/item:text-slate-800'
                    }`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      <div>
        <p className="mb-1.5 px-3 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </p>
        <Link
          href="/workspace"
          className="group/item flex items-center gap-3 rounded-none border-l-4 border-transparent px-3 py-2 pl-[8px] text-sm text-slate-500 transition-all duration-150 hover:bg-slate-50 hover:text-slate-900"
        >
          <Briefcase className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover/item:scale-105 group-hover/item:text-slate-800" />
          <span>Business workspace</span>
        </Link>
      </div>
    </nav>
  );

  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-50 flex h-12 items-center justify-between border-b border-slate-200 bg-white px-3 lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <img src="/logo.png" alt="IndNetGlobal" className="h-7 w-7 object-contain" />
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900">IndNetGlobal</span>
            <span className="inline-flex shrink-0 items-center border border-emerald-300 bg-emerald-100 px-1.5 py-px text-[8px] font-black uppercase tracking-wider text-emerald-700">
              Admin
            </span>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          aria-label="Toggle admin menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={`fixed bottom-0 left-0 right-0 z-50 max-h-[85vh] overflow-y-auto border-t border-slate-200 bg-white text-slate-900 transition-transform duration-300 lg:hidden ${
          mobileOpen ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200 text-xs font-bold shadow-sm ${
                user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')
              }`}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <>
                  {user?.first_name?.[0]}
                  {user?.last_name?.[0]}
                </>
              )}
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-xs font-medium text-slate-500">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1 text-slate-500 hover:text-slate-900"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {navigation(true)}
        <div className="border-t border-slate-100 p-3">
          <button
            onClick={() => setLogoutConfirmOpen(true)}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-[#f8fafc] text-slate-800 lg:flex">
        <div className="flex h-18 items-center border-b border-slate-200 bg-white px-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="IndNetGlobal" className="h-9 w-9 object-contain" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="block text-sm font-extrabold tracking-tight text-slate-900">IndNetGlobal</span>
                <span className="inline-flex shrink-0 items-center border border-emerald-300 bg-emerald-100 px-1.5 py-px text-[8px] font-black uppercase tracking-wider text-emerald-700">
                  Admin
                </span>
              </div>
              <span className="block text-[0.62rem] font-bold uppercase tracking-[0.14em] text-slate-400">
                Platform Console
              </span>
            </div>
          </Link>
        </div>
        {navigation()}
        <div className="border-t border-slate-200 p-3">
          <div className="mb-2.5 flex items-center gap-2.5 px-2">
            <div
              className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200 text-xs font-bold shadow-sm ${
                user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')
              }`}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <>
                  {user?.first_name?.[0]}
                  {user?.last_name?.[0]}
                </>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="truncate text-xs font-medium text-slate-500">{user?.email}</p>
            </div>
          </div>
          <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            <ShieldCheck className="h-3 w-3" /> Super administrator
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start rounded-none font-bold text-slate-600 transition-colors hover:bg-slate-200/50 hover:text-slate-900"
            onClick={() => setLogoutConfirmOpen(true)}
            leftIcon={<LogOut className="h-4 w-4" />}
          >
            Sign Out
          </Button>
        </div>
      </aside>

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={logout}
      />
    </>
  );
}
