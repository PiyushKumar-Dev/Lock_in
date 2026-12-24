import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthProvider';
import { ToastProvider } from '../components/feedback/Toast';
import { AppRoutes } from '../App';

const me = {
  id: '1',
  email: 'a@b.co',
  username: 'tester',
  displayName: 'Test User',
  avatarUrl: null,
  bio: null,
  timezone: 'UTC',
  emailVerified: true,
  onboarded: true,
  settings: { dayStart: '06:00', streakAt: 60, proteinTarget: null, kcalTarget: null, waterTarget: null },
  privacy: {
    profile: 'friends',
    showDayScore: true,
    showStreak: true,
    showWeekScore: true,
    showHeatmap: true,
    showMainGoal: true,
    shareDayPlan: false,
  },
  mainGoal: null,
  stats: { currentStreak: 0, bestStreak: 0 },
  createdAt: '2026-12-15T00:00:00.000Z',
};
const D = '2026-12-14';
const block = (id: string, over: object = {}) => ({
  id,
  title: `Block ${id}`,
  categoryId: null,
  plannedMin: 60,
  actualMin: null,
  fixedStart: null,
  startedAt: null,
  status: 'pending',
  notes: '',
  position: 0,
  ...over,
});
const score = { score: 0, credit: 0, missed: 0, done: 0, total: 2, plannedMin: 120, qualifies: false };

const formats = [{ id: 'f'.repeat(24), name: 'Exam day', blocks: [{ title: 'Paper', plannedMin: 180 }] }];
let calls: Array<{ url: string; method: string; body: unknown }> = [];
function server(dayBlocks: object[]) {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });
      const json = (b: unknown, status = 200) =>
        new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.endsWith('/auth/refresh')) return json({ accessToken: 't', user: me });
      if (method === 'PATCH' && url.includes(`/days/${D}/blocks/`)) {
        const id = url.split('/').pop();
        dayBlocks = dayBlocks.map((b) =>
          (b as { id: string }).id === id ? { ...b, ...(body as object) } : b,
        );
      }
      if (url.includes(`/days/${D}`)) return json({ date: D, notes: '', blocks: dayBlocks, score });
      if (url.includes('/days/'))
        return json({
          date: '2026-12-13',
          notes: '',
          blocks: [],
          score: { ...score, score: null, total: 0 },
        });
      if (url.includes('/stats/streak'))
        return json({ current: 4, best: 9, streakAt: 60, today: { date: D, score: 0, onLine: false } });
      if (url.endsWith('/templates')) return json({ items: formats });
      return json({ items: [] });
    }),
  );
}

const renderAt = (path: string) =>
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

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.setItem('lockin-offline-user', JSON.stringify(me)); // signed in before
});

describe('Today page', () => {
  it('an empty day offers only the formats you made, and uses one with a tap', async () => {
    server([]);
    renderAt(`/today?date=${D}`);
    const mine = await screen.findByRole('group', { name: 'My day formats' });
    expect(
      within(mine)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Exam day']);
    await userEvent.click(within(mine).getByRole('button', { name: 'Exam day' }));
    await waitFor(() =>
      expect(calls.find((c) => c.url.includes('/apply-template'))?.body).toEqual({
        templateId: 'f'.repeat(24),
        mode: 'replace',
      }),
    );
  });

  it('shows the plan, and saves a tick with an optimistic update', async () => {
    server([
      block('aaaaaaaaaaaaaaaaaaaaaaaa', { position: 0 }),
      block('bbbbbbbbbbbbbbbbbbbbbbbb', { position: 1, fixedStart: '08:00' }),
    ]);
    renderAt(`/today?date=${D}`);
    expect(await screen.findByText('0 of 2 done')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark Block aaaaaaaaaaaaaaaaaaaaaaaa done' }));
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        calls.some((c) => c.method === 'PATCH' && (c.body as { status: string }).status === 'done'),
      ).toBe(true),
    );
  });

  it('adds typed lines to the end of the plan', async () => {
    server([block('aaaaaaaaaaaaaaaaaaaaaaaa')]);
    renderAt(`/today?date=${D}`);
    await screen.findByText('0 of 1 done');
    await userEvent.type(screen.getByPlaceholderText(/^Add: /), 'Maths 45, Gym 6pm{Enter}');
    await waitFor(() =>
      expect(
        calls.filter((c) => c.method === 'POST' && c.url.endsWith('/blocks')).map((c) => c.body),
      ).toEqual([
        expect.objectContaining({ title: 'Maths', plannedMin: 45 }),
        expect.objectContaining({ title: 'Gym', fixedStart: '18:00' }),
      ]),
    );
  });

  it('delete shows an undo toast that restores the block', async () => {
    server([block('aaaaaaaaaaaaaaaaaaaaaaaa')]);
    renderAt(`/today?date=${D}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Open Block aaaaaaaaaaaaaaaaaaaaaaaa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete block' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === 'POST' &&
            c.url.endsWith('/blocks') &&
            (c.body as { id: string }).id === 'aaaaaaaaaaaaaaaaaaaaaaaa',
        ),
      ).toBe(true),
    );
  });

  it('autosaves a title after typing stops', async () => {
    server([block('aaaaaaaaaaaaaaaaaaaaaaaa')]);
    renderAt(`/today?date=${D}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Open Block aaaaaaaaaaaaaaaaaaaaaaaa' }));
    const title = screen.getByLabelText('Block title');
    await userEvent.clear(title);
    await userEvent.type(title, 'Deep work');
    await userEvent.tab();
    await waitFor(() =>
      expect(
        calls.some((c) => c.method === 'PATCH' && (c.body as { title: string }).title === 'Deep work'),
      ).toBe(true),
    );
  });
});
