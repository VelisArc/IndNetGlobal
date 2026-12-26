'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, RefreshCw, Search } from 'lucide-react';
import { apiErrorMessage, apiGet } from '@/lib/api';
import { ADMIN_ROLE_PATHS, canAccessAdminPath, PLATFORM_ROLE_LABELS } from '@/lib/admin-access';
import { useAuthStore } from '@/stores/auth-store';
import { AdminPageHeader } from '@/components/admin/admin-ui';

type Route = { method: string; path: string; registered: boolean; roles: string[] | null; role_guard: boolean; conditional?: boolean;
  platform_key?: { mode: 'scoped' | 'session_only' | 'unavailable'; scope: string | null; roles: string[] } };
type Page = { path: string; label: string; area: string; routes: Route[] };
type Register = { generated_at: string; pages: Page[] };
const roleLabels: Record<string, string> = { owner: 'Owner', super_admin: 'Super admin', ...PLATFORM_ROLE_LABELS };

function routeAccess(route: Route, role: string) {
  if (!route.registered) return 'Missing route';
  if (!route.roles?.length) return 'No role rule';
  if (!route.role_guard) return 'Guard unverified';
  const canonical = (value: string) => value === 'super_admin' ? 'owner' : value;
  return canonical(role) === 'owner' || route.roles.some(value => canonical(value) === canonical(role))
    ? 'Role allowed' : 'Role restricted';
}

export default function AdminCoveragePage() {
  const currentRole = useAuthStore(state => state.user?.role);
  const [role, setRole] = useState(currentRole || 'owner');
  const [data, setData] = useState<Register | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await apiGet<Register>('/private/admin/capabilities')); }
    catch (e) { setError(apiErrorMessage(e, 'Could not load API coverage')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const pages = useMemo(() => data?.pages || [], [data?.pages]);
  const routes = pages.flatMap(page => page.routes);
  const missing = routes.filter(route => !route.registered).length;
  const unscoped = routes.filter(route => route.registered && (!route.roles?.length || !route.role_guard)).length;
  const readMismatches = pages.filter(page => canAccessAdminPath(role, page.path) &&
    page.routes.some(route => route.method === 'GET' && !route.conditional && routeAccess(route, role) === 'Role restricted'));
  const areas = [...new Set(pages.map(page => page.area))].sort();
  const visible = useMemo(() => pages.filter(page => (!area || page.area === area) &&
    [page.label, page.path, page.area, ...page.routes.map(route => route.path)].join(' ').toLowerCase().includes(query.toLowerCase())),
  [pages, area, query]);

  return <div className="space-y-4">
    <AdminPageHeader title="API coverage" description="Registered owner-panel routes and declared role permissions."
      action={<button type="button" onClick={() => void load()} disabled={loading}
        className="inline-flex items-center gap-2 border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
      </button>} />
    {error && <p role="alert" className="border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!data && loading && <p role="status" className="text-sm text-slate-600">Loading registered routes…</p>}
    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">
        {[['Panel pages', pages.length], ['Registered routes', routes.length - missing], ['Missing routes', missing]].map(([label, value]) =>
          <div key={label} className="border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
          </div>)}
      </div>
      <p className="border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
        Route registration and role metadata are checked on this server. Service-level permissions, tenant restrictions,
        provider configuration and successful requests require separate verification. {unscoped} routes have no explicit role rule or guard.
      </p>
      {readMismatches.length > 0 && <div role="status" className="border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        {readMismatches.length} visible page(s) have a read endpoint restricted for the selected role.
        Review the role access rows below.
      </div>}
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-48 flex-1 items-center gap-2 border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 text-slate-500" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search pages or endpoints"
            className="w-full py-2 text-sm outline-none" />
        </label>
        <select aria-label="Area" value={area} onChange={e => setArea(e.target.value)} className="border border-slate-200 bg-white px-3 py-2 text-xs">
          <option value="">All areas</option>{areas.map(item => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Inspect role" value={role} onChange={e => setRole(e.target.value)} className="border border-slate-200 bg-white px-3 py-2 text-xs">
          {Object.keys(ADMIN_ROLE_PATHS).map(item => <option key={item} value={item}>{roleLabels[item] || item}</option>)}
        </select>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {visible.map(page => <section key={page.path} className="border border-slate-200 bg-white p-4">
          <header className="mb-3 flex items-start justify-between gap-2">
            <div><p className="text-xs text-slate-500">{page.area}</p><h2 className="text-sm font-semibold text-slate-900">{page.label}</h2></div>
            {canAccessAdminPath(currentRole, page.path) && <Link href={page.path} className="text-xs text-blue-700 hover:underline">Open page</Link>}
          </header>
          <p className="mb-2 text-xs text-slate-500">Page access for selected role · {canAccessAdminPath(role, page.path) ? 'Allowed' : 'Restricted'}</p>
          <ul className="divide-y divide-slate-100">
            {page.routes.map(route => {
              const status = routeAccess(route, role);
              const key = route.platform_key;
              return <li key={route.method + route.path} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0"><span className="break-all font-mono text-[11px] text-slate-700">{route.method} {route.path}{route.conditional ? ' (conditional action)' : ''}</span>
                  {key && <p className="mt-1 text-[11px] text-slate-500">Platform key · {key.mode === 'session_only' ? 'Session required' : key.mode === 'unavailable' ? 'Unavailable' : `${key.scope} · ${key.roles.includes(role) ? 'Role eligible' : 'Role restricted'}`}</p>}
                </div>
                <span className={`text-[11px] ${status === 'Role allowed' ? 'text-emerald-700' : status === 'Missing route' ? 'text-rose-700' : 'text-slate-500'}`}>{status}</span>
              </li>;
            })}
          </ul>
        </section>)}
      </div>
      {!visible.length && <p className="text-sm text-slate-500">No matching pages.</p>}
      <p className="flex items-center gap-1 text-xs text-slate-500"><Activity className="h-3.5 w-3.5" /> Snapshot {new Date(data.generated_at).toLocaleString()}</p>
    </>}
  </div>;
}
