'use client';

/**
 * Workspace account kind.
 *
 * A personal account and a registered company share the same workspace shell,
 * but they do not need the same modules. This provider resolves which one the
 * signed-in organisation is, keeps the answer cached so the sidebar never
 * flashes the wrong navigation, and offers a refresh hook that the company
 * registration flow calls so the company modules unlock immediately.
 *
 * The public identity endpoint is the single source of truth: it already
 * resolves legacy personal orgs and prefers a published company profile.
 */

import React from 'react';
import { apiGet } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { PLATFORM_PANEL_NAMES } from '@/lib/admin-access';

export type AccountKind = 'company' | 'personal';

/** Fired whenever the organisation kind may have changed. */
export const ACCOUNT_KIND_EVENT = 'indnet-account-kind-changed';

const CACHE_PREFIX = 'indnet_account_kind:';

function cacheKey(orgId: string) {
  return `${CACHE_PREFIX}${orgId}`;
}

function readCachedKind(orgId?: string | null): AccountKind | null {
  if (!orgId || typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(cacheKey(orgId));
    return value === 'company' || value === 'personal' ? value : null;
  } catch {
    return null;
  }
}

function writeCachedKind(orgId: string | null | undefined, kind: AccountKind) {
  if (!orgId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(cacheKey(orgId), kind);
  } catch {
    // A full storage quota must never block navigation.
  }
}

/**
 * Announce a kind change. Pass the new kind when it is already known (company
 * registration) to update the cache optimistically; omit it to force a
 * re-resolve from the API.
 */
export function notifyAccountKindChanged(kind?: AccountKind) {
  if (typeof window === 'undefined') return;
  if (kind) {
    let orgId: string | null = null;
    try {
      orgId = window.localStorage.getItem('organization_id');
    } catch {
      orgId = null;
    }
    writeCachedKind(orgId, kind);
  }
  window.dispatchEvent(new Event(ACCOUNT_KIND_EVENT));
}

interface AccountKindContextValue {
  kind: AccountKind | null;
  isPersonal: boolean;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

const AccountKindContext = React.createContext<AccountKindContextValue>({
  kind: null,
  isPersonal: false,
  isLoading: false,
  refresh: async () => {},
});

export function AccountKindProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const orgId = user?.organization_id || null;
  // Platform operators need every business module regardless of their own
  // organisation, so they always resolve as a company.
  const isPlatformOperator = Boolean(
    user?.role && PLATFORM_PANEL_NAMES[user.role],
  );
  const [kind, setKind] = React.useState<AccountKind | null>(() =>
    readCachedKind(orgId),
  );
  const [isLoading, setIsLoading] = React.useState(
    () => readCachedKind(orgId) === null,
  );
  const requestVersion = React.useRef(0);

  const load = React.useCallback(async () => {
    const version = ++requestVersion.current;
    if (!orgId) {
      setKind(null);
      setIsLoading(false);
      return;
    }
    try {
      const identity = await apiGet<{ kind?: string }>(
        `/public/orgs/${encodeURIComponent(orgId)}/identity`,
        undefined,
        { silentStatuses: [400, 403, 404] },
      );
      if (version !== requestVersion.current) return;
      const next: AccountKind =
        identity?.kind === 'personal' ? 'personal' : 'company';
      setKind(next);
      writeCachedKind(orgId, next);
    } catch {
      // Keep the cached answer (if any) instead of guessing wrong.
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, [orgId]);

  // Re-resolve when the signed-in organisation changes.
  React.useEffect(() => {
    const cached = readCachedKind(orgId);
    setKind(cached);
    if (!orgId) {
      setIsLoading(false);
      return;
    }
    // A cached answer renders immediately and revalidates in the background.
    setIsLoading(cached === null);
    const reqRef = requestVersion;
    void load();
    return () => { reqRef.current++; };
  }, [orgId, load]);

  // Registration and cross-tab auth changes ask for a fresh answer.
  React.useEffect(() => {
    const onChanged = () => {
      void load();
    };
    window.addEventListener(ACCOUNT_KIND_EVENT, onChanged);
    window.addEventListener('indnet-auth-changed', onChanged);
    return () => {
      window.removeEventListener(ACCOUNT_KIND_EVENT, onChanged);
      window.removeEventListener('indnet-auth-changed', onChanged);
    };
  }, [load]);

  const value = React.useMemo<AccountKindContextValue>(() => {
    const resolvedKind = isPlatformOperator ? 'company' : kind;
    return {
      kind: resolvedKind,
      isPersonal: resolvedKind === 'personal',
      isLoading,
      refresh: load,
    };
  }, [isPlatformOperator, kind, isLoading, load]);

  return (
    <AccountKindContext.Provider value={value}>
      {children}
    </AccountKindContext.Provider>
  );
}

export function useAccountKind(): AccountKindContextValue {
  return React.useContext(AccountKindContext);
}
