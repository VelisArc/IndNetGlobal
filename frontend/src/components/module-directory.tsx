'use client';

import { useId, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';

type ModuleGroup = {
  label: string;
  items: { href: string; label: string; icon: ComponentType<{ className?: string }> }[];
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function ModuleDirectory({
  title,
  description,
  groups,
  backHref,
}: {
  title: string;
  description: string;
  groups: ModuleGroup[];
  backHref?: string;
}) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const terms = normalize(query).split(' ').filter(Boolean);
  const filtered = groups.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const destination = item.href.split('?')[0].split('/').at(-1);
      const searchable = normalize([item.label, destination, group.label].join(' '));
      return terms.every((term) => searchable.includes(term));
    }),
  })).filter((group) => group.items.length);
  const resultCount = filtered.reduce((count, group) => count + group.items.length, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="border border-slate-200 bg-white px-4 py-5 sm:px-6">
        {backHref && (
          <Link href={backHref} className="mb-2 inline-block text-sm font-semibold text-blue-800 hover:underline">
            All modules
          </Link>
        )}
        <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
        <label htmlFor={searchId} className="sr-only">Search modules</label>
        <div className="relative mt-4 max-w-xl">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search modules"
            className="w-full border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-blue-600"
          />
        </div>
        <p aria-live="polite" className="mt-2 text-xs text-slate-600">
          {resultCount} {resultCount === 1 ? 'module' : 'modules'}
        </p>
      </header>

      {filtered.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h2 className="mb-2 text-base font-semibold text-slate-900">{group.label}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  prefetch={false}
                  className="flex h-full items-center gap-3 border border-slate-200 bg-white p-3 text-sm font-medium text-slate-900 hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <Icon className="h-4 w-4 shrink-0 text-blue-800" />
                  <span>{label}</span>
                  <ArrowUpRight aria-hidden="true" className="ml-auto h-4 w-4 shrink-0 text-slate-500" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {resultCount === 0 && (
        <p className="border border-slate-200 bg-white p-5 text-sm text-slate-600" role="status">
          {query.trim() ? 'No modules match your search.' : 'No modules are available in this category for your account.'}
        </p>
      )}
    </div>
  );
}
