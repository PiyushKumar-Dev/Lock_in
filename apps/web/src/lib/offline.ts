import { useSyncExternalStore } from 'react';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query } from '@tanstack/react-query';
import type { MeDto } from '@lockin/shared';

/*
 * Offline support (step 7). Three pieces work together:
 * 1. The service worker (public/sw.js) keeps the website's own files, so the app opens without a network.
 * 2. A copy of a few query results (your days, streak, categories, tasks, day formats) is saved in localStorage,
 *    so Today opens at once with your last-seen plan, and works offline.
 * 3. Changes made while offline wait in TanStack Query's mutation queue (it pauses when the browser is
 *    offline) and are sent automatically when the connection comes back, while the tab stays open.
 */

const CACHE_KEY = 'lockin-cache';
const USER_KEY = 'lockin-offline-user';
export const OFFLINE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

/** Only these query families are saved for offline use. Social data is always fetched fresh. */
const KEEP = new Set(['day', 'streak', 'categories', 'tasks', 'range', 'templates', 'metrics']);
export const shouldPersist = (q: Query) => q.state.status === 'success' && KEEP.has(String(q.queryKey[0]));

export const persister =
  typeof window !== 'undefined'
    ? createAsyncStoragePersister({ storage: window.localStorage, key: CACHE_KEY, throttleTime: 2000 })
    : undefined;

/** The signed-in user's profile (no tokens) so the app can open in offline mode. */
export const offlineUser = {
  save(u: MeDto) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(u));
    } catch {
      /* storage full or blocked: offline mode just won't be available */
    }
  },
  load(): MeDto | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as MeDto) : null;
    } catch {
      return null;
    }
  },
  /** Sign-out and account deletion wipe both the saved user and the saved data. */
  clear() {
    try {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(CACHE_KEY);
    } catch {
      /* ignore */
    }
  },
};

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
/** true while the browser says it has a network connection. */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
