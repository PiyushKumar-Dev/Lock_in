import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthProvider';
import { ToastProvider } from '../components/feedback/Toast';
import { AppRoutes } from '../App';

/* Shared test helpers: a signed-in user, a fake API (fetch stub) that records every call, and a renderer. */

export const baseMe = {
  id: '1',
  email: 'a@b.co',
  username: 'tester',
  displayName: 'Test User',
  avatarUrl: null,
  bio: null,
  about: { role: null, focus: null },
  timezone: 'UTC',
  country: null as string | null,
  emailVerified: true,
  onboarded: true,
  settings: {
    dayStart: '06:00',
    streakAt: 60,
    proteinTarget: 120,
    kcalTarget: null,
    waterTarget: 3,
    hiddenPages: [] as string[],
  },
  privacy: {
    profile: 'friends',
    showDayScore: true,
    showStreak: true,
    showWeekScore: true,
    showHeatmap: true,
    showMainGoal: true,
    showAbout: true,
    shareDayPlan: false,
  },
  mainGoal: null as null | Record<string, unknown>,
  stats: { currentStreak: 0, bestStreak: 0 },
  createdAt: '2026-12-15T00:00:00.000Z',
};
export type Me = typeof baseMe;
export const D = '2026-12-14';

export type Call = { url: string; method: string; body: unknown };
export let calls: Call[] = [];
type Handler = (c: Call) => unknown;

/** A fake API: `routes` answers first (by "METHOD /path-prefix"), then sensible empty defaults. */
/** Pretend this browser has signed in before (the app only tries the refresh cookie then). */
export const signedInBefore = (me: unknown) =>
  localStorage.setItem('lockin-offline-user', JSON.stringify(me));

export function server(me: Me, routes: Record<string, Handler> = {}) {
  calls = [];
  signedInBefore(me);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const call = { url, method, body };
      calls.push(call);
      const json = (b: unknown, status = 200) =>
        status === 204
          ? new Response(null, { status })
          : new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
      const path = url.replace(/^.*\/api\/v1/, '');
      for (const [k, h] of Object.entries(routes)) {
        const [m, p] = k.split(' ');
        if (m === method && path.startsWith(p!)) {
          const r = h(call);
          return r instanceof Response ? r : json(r);
        }
      }
      if (path === '/auth/refresh') return json({ accessToken: 't', user: me });
      if (path.startsWith('/me')) return json({ ...me, ...(body as object) });
      if (path.startsWith('/days/'))
        return json({
          date: D,
          notes: '',
          blocks: [],
          score: { score: null, credit: 0, missed: 0, done: 0, total: 0, plannedMin: 0, qualifies: false },
        });
      if (path.startsWith('/stats/streak'))
        return json({ current: 0, best: 0, streakAt: 60, today: { date: D, score: null, onLine: false } });
      if (/^\/diet\/\d{4}/.test(path))
        return json({ date: D, water: null, entries: [], protein: 0, kcal: 0 });
      if (/^\/workouts\/\d{4}/.test(path)) return json({ date: D, entries: [] });
      if (path.startsWith('/notifications/unread-count')) return json({ count: 0 });
      if (path.startsWith('/leaderboards'))
        return json({
          scope: 'friends',
          period: 'week',
          groupId: null,
          rows: [],
          me: null,
          notListed: null,
          total: 0,
          nextCursor: null,
          updatedAt: new Date().toISOString(),
        });
      return json({ items: [], nextCursor: null });
    }),
  );
}

export const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

export const sent = (method: string, part: string) =>
  calls.filter((c) => c.method === method && c.url.includes(part));
