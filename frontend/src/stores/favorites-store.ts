'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

const guestKey = 'favorites';
function readGuest(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(guestKey) || '[]');
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
  } catch { return []; }
}

type FavoritesState = {
  owner: string | null;
  ids: string[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  saving: boolean;
  initialize: (owner: string, retry?: boolean) => Promise<void>;
  toggle: (id: string) => Promise<boolean>;
};
let generation = 0;
export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  owner: null, ids: [], status: 'idle', saving: false,
  initialize: async (owner, retry = false) => {
    if (get().owner === owner && get().status !== 'idle' && !retry) return;
    const current = ++generation;
    set({ owner, ids: [], status: 'loading', saving: false });
    const guest = readGuest();
    if (owner === 'guest') {
      set({ ids: guest, status: 'ready' });
      return;
    }
    try {
      const data = await apiGet<{ product_ids: string[] }>('/private/favorites');
      if (current !== generation) return;
      let ids = Array.isArray(data.product_ids) ? data.product_ids : [];
      if (guest.length) {
        const merged = [...new Set([...ids, ...guest])].slice(0, 500);
        if (merged.length !== ids.length) {
          const result = await apiPost<{ product_ids: string[] }>('/private/favorites/sync', { product_ids: merged });
          ids = result.product_ids;
        }
        if (current !== generation) return;
        localStorage.removeItem(guestKey);
      }
      set({ ids, status: 'ready' });
    } catch {
      if (current === generation) set({ status: 'error' });
    }
  },
  toggle: async (id) => {
    const { ids, owner, status, saving } = get();
    if (status !== 'ready' || saving) throw new Error('Favorites are not ready. Please try again.');
    const added = !ids.includes(id);
    const next = added ? [...ids, id] : ids.filter(value => value !== id);
    if (next.length > 500) throw new Error('You can save up to 500 products.');
    const current = generation;
    set({ saving: true });
    try {
      if (owner === 'guest') {
        localStorage.setItem(guestKey, JSON.stringify(next));
      } else {
        const result = await apiPost<{ product_ids: string[] }>('/private/favorites/sync', { product_ids: next });
        if (current !== generation) throw new Error('Session changed.');
        set({ ids: result.product_ids });
        return added;
      }
      if (current === generation) set({ ids: next });
      return added;
    } finally {
      if (current === generation) set({ saving: false });
    }
  },
}));

export function useFavorites() {
  const { user, hasHydrated } = useAuthStore();
  const store = useFavoritesStore();
  const owner = user?.id || 'guest';
  const initialize = store.initialize;
  useEffect(() => {
    if (hasHydrated) void initialize(owner);
  }, [hasHydrated, owner, initialize]);
  return { ...store, ready: hasHydrated && store.owner === owner && store.status === 'ready',
    signedIn: Boolean(user), retry: () => initialize(owner, true) };
}
