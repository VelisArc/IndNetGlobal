'use client';

import React from 'react';
import Link from 'next/link';
import {
  Briefcase,
  ChevronDown,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { LogoutConfirmModal } from '@/components/logout-confirm-modal';
import { getAvatarGradient } from '@/lib/utils';

export function AdminHeader() {
  const { user, logout } = useAuthStore();
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);

  return (
    <header className="hidden h-18 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-none lg:flex lg:px-6">
      <Breadcrumbs homeHref="/admin" />

      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 md:inline-flex">
          <ShieldCheck className="h-3.5 w-3.5" />
          Super admin
        </span>

        <Link
          href="/workspace"
          className="hidden items-center gap-2 border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 md:inline-flex"
        >
          <Briefcase className="h-4 w-4 text-slate-400" />
          Business workspace
        </Link>

        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-slate-100"
          >
            <div
              className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200 text-xs font-bold shadow-sm ${
                user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name, user?.last_name)
              }`}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <span>
                  {user?.first_name?.[0]}
                  {user?.last_name?.[0]}
                </span>
              )}
            </div>
            <div className="hidden pr-1 text-left sm:block">
              <p className="text-sm font-bold leading-tight text-slate-900">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-[10px] font-semibold text-slate-500">{user?.email}</p>
            </div>
            <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
              <div className="absolute right-0 top-full z-20 mt-1.5 w-56 border border-slate-300 bg-white py-1.5 shadow-none animate-fade-in">
                <div className="border-b border-slate-200 px-4 py-2">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {user?.first_name} {user?.last_name}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> Super administrator
                  </p>
                </div>
                <Link
                  href="/workspace"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <Briefcase className="h-4 w-4 text-slate-400" /> Business workspace
                </Link>
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <LogOut className="h-4 w-4 text-slate-400" /> Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={logout}
      />
    </header>
  );
}
