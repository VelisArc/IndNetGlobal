'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Crown,
  LogOut,
  Menu,
  Search,
  Settings,
  X,
  ArrowLeftRight,
  Building2,
  Heart,
  ListChecks,
  ChevronDown,
} from '@/components/icons/lucide-fallback';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from './ui/button';
import { LogoutConfirmModal } from './logout-confirm-modal';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { CompanyProfileGate } from './company-profile-gate';
import { canAccessAdminPath, PLATFORM_PANEL_NAMES } from '@/lib/admin-access';
import { getAdminNavigation, getWorkspaceNavigation } from '@/lib/module-navigation';
import { useAccountKind } from './account-kind-provider';

const PRIMARY_WORKSPACE_HREFS = new Set([
  '/workspace/products',
  '/workspace/suppliers',
  '/workspace/quotes',
  '/workspace/rfqs',
  '/workspace/approvals',
  '/workspace/orders',
  '/workspace/inventory',
  '/workspace/shipments',
  '/workspace/control-tower',
  '/workspace/analytics',
]);

function isItemActive(pathname: string, href: string) {
  const cleanHref = href.split('?')[0];
  const exactOnly = ['/workspace', '/workspace/modules', '/admin', '/admin/broadcasts'].includes(cleanHref);
  return pathname === cleanHref || (!exactOnly && pathname.startsWith(cleanHref + '/'));
}

export function Sidebar({ variant = 'workspace' }: { variant?: 'workspace' | 'admin' } = {}) {
  const isAdmin = variant === 'admin';
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  // A personal account only gets the modules it can actually use; the company
  // modules appear once a company profile exists.
  const { isPersonal } = useAccountKind();
  const modulePanelId = React.useId();
  const panelName = PLATFORM_PANEL_NAMES[user?.role || ''] || 'Platform Panel';
  const roleBadge = panelName.replace(/\sPanel$/, '');
  const hasPlatformPanel = canAccessAdminPath(user?.role, '/admin');
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [moreModulesOpen, setMoreModulesOpen] = React.useState(false);
  const [moduleSearch, setModuleSearch] = React.useState('');
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = React.useState(false);

  const workspaceGroups = React.useMemo(() => getWorkspaceNavigation(isPersonal), [isPersonal]);
  const adminGroups = React.useMemo(() => getAdminNavigation(user?.role), [user?.role]);
  const visibleWorkspaceGroups = workspaceGroups
    .filter((group) => group.label !== 'Workspace')
    .map((group) => ({
      ...group,
      items: group.items.filter(({ href, label }) => {
        if (PRIMARY_WORKSPACE_HREFS.has(href)) return false;
        const query = moduleSearch.trim().toLowerCase();
        return !query || `${label} ${href} ${group.label}`.toLowerCase().includes(query);
      }),
    }))
    .filter((group) => group.items.length > 0);

  const navigation = (mobile = false) => {
    const primaryWorkspaceGroup = {
      label: 'Workspace',
      items: [
        ...workspaceGroups
          .filter((group) => group.label === 'Workspace')
          .flatMap((group) => group.items),
        ...workspaceGroups
          .filter((group) => group.label !== 'Workspace')
          .flatMap((group) => group.items.filter(({ href }) => PRIMARY_WORKSPACE_HREFS.has(href))),
      ],
    };
    const baseGroups = isAdmin ? adminGroups : [
      primaryWorkspaceGroup,
      {
        label: 'More modules',
        items: [],
      },
    ];
    const switchGroup = isAdmin
      ? { label: 'Switch', items: [{ href: '/workspace', label: 'Business Workspace', icon: ArrowLeftRight }] }
      : hasPlatformPanel
        ? { label: 'Switch', items: [{ href: '/admin', label: panelName, icon: Crown }] }
        : null;
    const groups = [...baseGroups.filter((group) => group.label !== 'Switch'), ...(switchGroup ? [switchGroup] : [])];
    return (
    <nav aria-label={isAdmin ? "Admin navigation" : "Workspace navigation"} className={mobile ? 'space-y-4 p-3' : 'flex-1 space-y-5 overflow-y-auto p-3'}>
      {groups.map((group) => {
        const visibleItems = group.items;
        if (!isAdmin && group.label === 'More modules') {
          return (
            <section key={group.label} aria-label={group.label} className="border-t border-slate-200 pt-3">
              <button
                type="button"
                aria-expanded={moreModulesOpen}
                aria-controls={`${modulePanelId}-${mobile ? 'mobile' : 'desktop'}`}
                onClick={() => setMoreModulesOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                <span className="flex items-center gap-3">
                  <ListChecks aria-hidden="true" className="h-4 w-4 text-slate-500" />
                  More modules
                </span>
                <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${moreModulesOpen ? 'rotate-180' : ''}`} />
              </button>
              <div
                id={`${modulePanelId}-${mobile ? 'mobile' : 'desktop'}`}
                hidden={!moreModulesOpen}
                className="space-y-2 px-2 pb-3"
              >
                  <label className="relative block">
                    <span className="sr-only">Search all workspace modules</span>
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={moduleSearch}
                      onChange={(event) => setModuleSearch(event.target.value)}
                      placeholder="Find a module"
                      className="w-full border border-slate-200 bg-white py-2 pl-9 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-700"
                    />
                  </label>
                  <Link
                    href="/workspace/modules"
                    prefetch={false}
                    onClick={() => mobile && setMobileOpen(false)}
                    className="block px-2 py-1 text-xs font-semibold text-blue-800 hover:underline"
                  >
                    Open all modules
                  </Link>
                  <div className="max-h-[46vh] space-y-1 overflow-y-auto">
                    {visibleWorkspaceGroups.map((moduleGroup) => (
                      <details key={moduleGroup.label} open={Boolean(moduleSearch.trim())} className="group/module border border-slate-200 bg-white">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-700 [&::-webkit-details-marker]:hidden">
                          <span>{moduleGroup.label}</span>
                          <span className="flex items-center gap-2 text-slate-400">
                            <span>{moduleGroup.items.length}</span>
                            <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-open/module:rotate-180" />
                          </span>
                        </summary>
                        <div className="max-h-64 overflow-y-auto border-t border-slate-100 py-1">
                          {moduleGroup.items.map((item) => {
                            const active = isItemActive(pathname, item.href);
                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                prefetch={false}
                                aria-current={active ? 'page' : undefined}
                                onClick={() => mobile && setMobileOpen(false)}
                                className={`flex items-center gap-2 px-3 py-2 text-xs ${active ? 'bg-blue-50 font-semibold text-blue-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
                              >
                                <item.icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span>{item.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </details>
                    ))}
                    {visibleWorkspaceGroups.length === 0 && (
                      <p role="status" className="px-3 py-3 text-xs text-slate-500">No modules match your search.</p>
                    )}
                  </div>
              </div>
            </section>
          );
        }
        if (visibleItems.length === 0) return null;
        return (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-slate-400">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {visibleItems.map((item) => {
              const active = isItemActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  prefetch={false}
                  aria-current={active ? 'page' : undefined}
                  href={item.href}
                  onClick={() => mobile && setMobileOpen(false)}
                  className={`group/item relative flex items-center gap-3 rounded-none px-3 py-2 text-sm transition-all duration-150 ${
                    active
                      ? 'bg-slate-100 border-l-4 border-slate-900 font-bold text-slate-900 pl-[8px]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900 border-l-4 border-transparent pl-[8px]'
                  }`}
                >
                  <item.icon className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover/item:scale-105 ${active ? 'text-slate-900' : 'text-slate-400 group-hover/item:text-slate-800'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
        );
      })}
    </nav>
    );
  };

  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-50 flex h-12 items-center justify-between border-b border-slate-200 bg-white px-3 lg:hidden">
        <Link href={isAdmin ? '/admin' : '/workspace'} prefetch={false} className="flex items-center gap-2">
          <img src="/brand-logo-256.png" alt="IndNetGlobal" className="h-7 w-7 object-contain" />
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900">IndNetGlobal</span>
            <span className={`inline-flex items-center rounded-none px-1.5 py-px text-[8px] font-black uppercase tracking-wider shrink-0 border ${isAdmin ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-amber-100 border-amber-300 text-amber-700'}`}>{isAdmin ? roleBadge : 'Beta'}</span>
          </div>
        </Link>
        <div className="flex items-center gap-1">
          {!isAdmin && (
            <a href="/search" className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-none animate-fade-in" aria-label="Search">
              <Search className="h-[18px] w-[18px]" />
            </a>
          )}
          <div className="relative flex items-center">
            <button
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              className="flex items-center gap-1.5 p-1.5 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              aria-label="Profile menu"
            >
              <div className={`flex h-7 w-7 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} font-bold text-[10px] border border-slate-200 shadow-sm`}>
                {user?.avatar_url ? (
                  <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span>
                    {user?.first_name?.[0]}{user?.last_name?.[0]}
                  </span>
                )}
              </div>
            </button>

            {profileDropdownOpen && (
              <>
                <div className="fixed inset-0 z-50" onClick={() => setProfileDropdownOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-52 bg-white border border-slate-300 py-1.5 z-[60] shadow-lg animate-fade-in text-left">
                  <div className="px-3.5 py-2 border-b border-slate-200">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user?.first_name} {user?.last_name}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
                  </div>
                  {!isAdmin && (
                  <CompanyProfileGate
                    organizationId={user?.organization_id}
                    onBeforeOpen={() => setProfileDropdownOpen(false)}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-400" /> View Public Profile
                  </CompanyProfileGate>
                  )}
                  {!isAdmin && (
                  <Link
                    href="/workspace/favorites"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Heart className="w-3.5 h-3.5 text-slate-400" /> Favorite Products
                  </Link>
                  )}
                  {!isAdmin && (
                  <Link
                    href="/workspace/settings"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" /> Settings
                  </Link>
                  )}
                  {isAdmin && (
                  <Link
                    href="/workspace"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors border-b border-slate-100"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" /> Business Workspace
                  </Link>
                  )}
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors w-full text-left font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5 text-slate-400" /> Sign Out
                  </button>
                </div>
              </>
            )}
          </div>

          <button onClick={() => setMobileOpen(!mobileOpen)} className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-none" aria-label="Toggle menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

      <aside inert={!mobileOpen} aria-hidden={!mobileOpen} className={`fixed bottom-0 left-0 right-0 z-50 max-h-[85vh] overflow-y-auto border-t border-slate-200 bg-white text-slate-900 transition-transform duration-300 lg:hidden ${mobileOpen ? 'translate-y-0' : 'translate-y-full'}`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} text-xs font-bold border border-slate-200 shadow-sm`}>
              {user?.avatar_url ? (
                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">{user?.first_name} {user?.last_name}</p>
              <p className="text-xs text-slate-500 font-medium">{user?.email}</p>
            </div>
          </div>
          <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        {navigation(true)}
        <div className="border-t border-slate-100 p-3">
          <button onClick={() => setLogoutConfirmOpen(true)} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors rounded-none">
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-[#f8fafc] text-slate-800 lg:flex rounded-none">
        <div className="flex h-18 items-center border-b border-slate-200 px-5 bg-white">
          <Link href={isAdmin ? '/admin' : '/'} className="flex items-center gap-2.5">
            <img src="/brand-logo-256.png" alt="IndNetGlobal" className="h-9 w-9 rounded-none object-contain" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="block text-sm font-extrabold tracking-tight text-slate-900">IndNetGlobal</span>
            <span className={`inline-flex items-center rounded-none px-1.5 py-px text-[8px] font-black uppercase tracking-wider shrink-0 border ${isAdmin ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-amber-100 border-amber-300 text-amber-700'}`}>{isAdmin ? roleBadge : 'Beta'}</span>
              </div>
              <span className="block text-[0.62rem] font-bold uppercase tracking-[0.14em] text-slate-400">{isAdmin ? panelName : isPersonal ? 'Personal Workspace' : 'Business Workspace'}</span>
            </div>
          </Link>
        </div>
        {navigation()}
        <div className="border-t border-slate-200 p-3">
          <div className="mb-2.5 flex items-center gap-2.5 px-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ${user?.avatar_url ? 'bg-white' : getAvatarGradient(user?.first_name ?? '', user?.last_name ?? '')} text-xs font-bold border border-slate-200 shadow-sm`}>
              {user?.avatar_url ? (
                <img src={getFullImageUrl(user.avatar_url)} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <>{user?.first_name?.[0]}{user?.last_name?.[0]}</>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{user?.first_name} {user?.last_name}</p>
              <p className="truncate text-xs text-slate-500 font-medium">{user?.email}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="w-full justify-start text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 transition-colors rounded-none font-bold" onClick={() => setLogoutConfirmOpen(true)} leftIcon={<LogOut className="h-4 w-4" />}>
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
