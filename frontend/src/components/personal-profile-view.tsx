'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  MapPin,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { getFullImageUrl } from '@/lib/utils';
import { PublicHeader } from './public-header';
import { PublicFooter } from './public-footer';
import { EntityKindBadge } from './entity-kind-badge';
import { companyProfileHref } from '@/lib/entity';

interface IdentityUser {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  role?: string | null;
  department?: string | null;
  city?: string | null;
  country?: string | null;
  email_verified?: boolean;
  member_since?: string | null;
}

interface PartnerIdentity {
  org_id: string;
  kind: 'company' | 'personal';
  name: string;
  avatar_url?: string | null;
  headline?: string | null;
  department?: string | null;
  city?: string | null;
  country?: string | null;
  verification_status?: string;
  member_since?: string | null;
  is_verified?: boolean;
  user?: IdentityUser | null;
}

type ViewState = 'loading' | 'ready' | 'missing' | 'redirecting';

const humanize = (value?: string | null) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatMonthYear = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
};

/**
 * Personal account profile. Personal accounts never publish a company profile,
 * so their links must land here instead of the company page or marketplace.
 */
export function PersonalProfileView({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [identity, setIdentity] = useState<PartnerIdentity | null>(null);
  const [state, setState] = useState<ViewState>('loading');

  useEffect(() => {
    if (!orgId) {
      setState('missing');
      return;
    }
    let cancelled = false;

    apiGet<PartnerIdentity>(
      `/public/orgs/${encodeURIComponent(orgId)}/identity`,
      undefined,
      { silentStatuses: [404] },
    )
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setState('missing');
          return;
        }
        // Defensive: a company id opened on the person route continues on the
        // company profile instead of showing a half-empty person card.
        if (data.kind === 'company') {
          setState('redirecting');
          router.replace(companyProfileHref(orgId) || '/search');
          return;
        }
        setIdentity(data);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('missing');
      });

    return () => {
      cancelled = true;
    };
  }, [orgId, router]);

  const location = identity
    ? [identity.city, identity.country].filter(Boolean).join(', ')
    : '';
  const memberSince = formatMonthYear(identity?.member_since);

  return (
    <div className="flex min-h-screen flex-col bg-surface-muted">
      <PublicHeader />

      <main className="page-shell w-full flex-1 py-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to marketplace
        </Link>

        {state === 'loading' && (
          <div className="mt-4 animate-pulse border border-slate-200 bg-white">
            <div className="flex items-start gap-5 border-b border-slate-100 p-6">
              <div className="h-20 w-20 bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-40 bg-slate-100" />
                <div className="h-3 w-24 bg-slate-100" />
                <div className="h-3 w-52 bg-slate-100" />
              </div>
            </div>
            <div className="grid gap-6 p-6 md:grid-cols-3">
              <div className="space-y-2 md:col-span-2">
                <div className="h-3 w-full bg-slate-100" />
                <div className="h-3 w-4/5 bg-slate-100" />
                <div className="h-3 w-2/3 bg-slate-100" />
              </div>
              <div className="h-24 bg-slate-50" />
            </div>
          </div>
        )}

        {state === 'redirecting' && (
          <div className="mt-4 border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">
              This partner is a company. Opening the company profile…
            </p>
            <Link
              href={companyProfileHref(orgId) || '/search'}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex border border-slate-300 px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50"
            >
              Open company profile
            </Link>
          </div>
        )}

        {state === 'missing' && (
          <div className="mt-4 border border-slate-200 bg-white p-10 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center border border-slate-200 bg-slate-50 text-slate-400">
              <UserRound className="h-8 w-8 stroke-[1.5]" />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-slate-900">
              Profile unavailable
            </h1>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
              This account is inactive or its profile is no longer published. Ask
              the partner to share a fresh profile link.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/search"
                className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" /> Browse marketplace
              </Link>
              <Link
                href="/supplier-network"
                className="inline-flex items-center gap-1.5 border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Building2 className="h-3.5 w-3.5" /> Supplier directory
              </Link>
            </div>
          </div>
        )}

        {state === 'ready' && identity && (
          <article className="mt-4 border border-slate-200 bg-white">
            <header className="flex flex-col gap-5 border-b border-slate-100 p-6 sm:flex-row sm:items-start sm:p-8">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-slate-50 text-xl font-medium text-slate-500">
                {identity.avatar_url ? (
                  <img
                    src={getFullImageUrl(identity.avatar_url)}
                    alt={identity.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>
                    {(identity.name || 'U')
                      .split(' ')
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold leading-tight tracking-tight text-slate-900">
                    {identity.name}
                  </h1>
                  <EntityKindBadge kind="personal" />
                </div>

                {(identity.headline || identity.department) && (
                  <p className="mt-1.5 text-sm text-slate-600">
                    {[humanize(identity.headline), identity.department]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  {location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> {location}
                    </span>
                  )}
                  {memberSince && (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" /> Member since{' '}
                      {memberSince}
                    </span>
                  )}
                </div>
              </div>
            </header>

            <div className="grid md:grid-cols-3">
              <section className="space-y-7 p-6 sm:p-8 md:col-span-2">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    About this account
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    This is a personal IndNet account. It belongs to an
                    individual buyer, not to a registered company, so it has no
                    company profile, catalogue or public business verification.
                    Purchase activity and conversations stay with the person
                    across the network.
                  </p>
                </div>

                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Account details
                  </h2>
                  <dl className="mt-2 divide-y divide-slate-100 border border-slate-200">
                    <div className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                      <dt className="text-slate-500">Account type</dt>
                      <dd className="font-medium text-slate-800">
                        Personal account
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                      <dt className="text-slate-500">Company profile</dt>
                      <dd className="font-medium text-slate-800">
                        Not published
                      </dd>
                    </div>
                    {identity.headline && (
                      <div className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                        <dt className="text-slate-500">Role</dt>
                        <dd className="font-medium text-slate-800">
                          {humanize(identity.headline)}
                        </dd>
                      </div>
                    )}
                    {location && (
                      <div className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                        <dt className="text-slate-500">Location</dt>
                        <dd className="font-medium text-slate-800">
                          {location}
                        </dd>
                      </div>
                    )}
                    {memberSince && (
                      <div className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                        <dt className="text-slate-500">Member since</dt>
                        <dd className="font-medium text-slate-800">
                          {memberSince}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <p className="text-xs leading-relaxed text-slate-500">
                  Companies publish a full company profile with catalogues,
                  certifications and verified business identity. Personal
                  accounts open this card instead, everywhere on IndNet.
                </p>
              </section>

              <aside className="space-y-5 border-t border-slate-100 p-6 sm:p-8 md:border-l md:border-t-0">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Verification
                  </h2>
                  <div className="mt-2 flex items-start gap-2 border border-slate-200 p-3">
                    <ShieldCheck
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        identity.is_verified
                          ? 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-medium text-slate-800">
                        {identity.is_verified
                          ? 'Email verified'
                          : 'Email not verified'}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        {identity.is_verified
                          ? 'The account email was confirmed by IndNet.'
                          : 'This account has not confirmed its email yet.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Link
                    href="/search"
                    className="flex w-full items-center justify-center gap-1.5 border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
                  >
                    <Search className="h-3.5 w-3.5" /> Browse marketplace
                  </Link>
                  <Link
                    href="/supplier-network"
                    className="flex w-full items-center justify-center gap-1.5 border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Building2 className="h-3.5 w-3.5" /> Company directory
                  </Link>
                </div>
              </aside>
            </div>
          </article>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}

export default PersonalProfileView;
