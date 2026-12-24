import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { addDays, mondayOf } from '@lockin/shared';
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
  privacy: {},
  mainGoal: null,
  stats: { currentStreak: 0, bestStreak: 0 },
  createdAt: '2026-12-15T00:00:00.000Z',
};
const today = new Date().toISOString().slice(0, 10);
const D = '2026-12-14';
const task = (id: string, over: object = {}) => ({
  id: id.padEnd(24, '0'),
  title: `Task ${id}`,
  scope: 'day',
  priority: 2,
  due: D,
  done: false,
  doneAt: null,
  missed: false,
  missedOn: null,
  budget: null,
  notes: '',
  createdAt: '2026-12-10T00:00:00.000Z',
  ...over,
});
const period = { score: 0, done: 0, total: 0, missed: 0 };
const dayStat = (date: string, score: number | null) => ({
  date,
  score,
  done: score == null ? 0 : 2,
  total: score == null ? 0 : 3,
  missed: 0,
  plannedMin: 0,
  qualifies: false,
  tasksDue: 0,
});

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };
let calls: Call[] = [];
let tasks: ReturnType<typeof task>[] = [];

function server(over: (c: Call) => unknown = () => undefined) {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const c = { url, method, body };
      calls.push(c);
      const json = (b: unknown, status = 200) =>
        new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
      const custom = over(c);
      if (custom !== undefined) return json(custom);
      if (url.endsWith('/auth/refresh')) return json({ accessToken: 't', user: me });
      if (url.includes('/tasks')) {
        if (method === 'POST') {
          const t = task('new', body);
          tasks = [...tasks, t];
          return json(t, 201);
        }
        if (method === 'PATCH') {
          const id = url.split('/').pop();
          tasks = tasks.map((t) => (t.id === id ? { ...t, ...body } : t));
          return json(tasks.find((t) => t.id === id));
        }
        return json({ items: tasks, nextCursor: null });
      }
      if (url.includes('/days/'))
        return json({
          date: D,
          notes: '',
          blocks: [],
          score: { score: null, credit: 0, missed: 0, done: 0, total: 0, plannedMin: 0, qualifies: false },
        });
      if (url.includes('/stats/streak'))
        return json({ current: 0, best: 0, streakAt: 60, today: { date: D, score: null, onLine: false } });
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
  tasks = [];
});

describe('Tasks page', () => {
  it('lists tasks, adds one, and marks one done', async () => {
    tasks = [task('a', { priority: 1, due: '2000-01-01' })];
    server();
    renderAt('/tasks');
    const list = await screen.findByRole('list', { name: 'Tasks' });
    expect(within(list).getByText('Task a')).toBeInTheDocument();
    expect(within(list).getByText(/Overdue/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('New task'), 'Read chapter 4{Enter}');
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.body?.title === 'Read chapter 4')).toBe(true),
    );

    await userEvent.click(within(list).getByRole('button', { name: 'Mark Task a done' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH' && c.body?.done === true)).toBe(true));
  });

  it('deletes a task with an Undo that cancels the delete', async () => {
    tasks = [task('a')];
    server();
    renderAt('/tasks');
    const list = await screen.findByRole('list', { name: 'Tasks' });
    await userEvent.click(within(list).getByRole('button', { name: 'Open Task a' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete "Task a"' }));
    expect(screen.queryByText('Task a')).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Task a')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('shows a budget box only for personal tasks and saves it', async () => {
    tasks = [task('a')];
    server();
    renderAt('/tasks');
    await userEvent.click(await screen.findByRole('button', { name: 'Open Task a' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Task a' }));
    expect(sheet.queryByLabelText('Budget')).not.toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Personal' }));
    await userEvent.type(await sheet.findByLabelText('Budget'), '250{Enter}');
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH' && c.body?.budget === 250)).toBe(true));
  });
});

describe('Today tasks panel', () => {
  it('shows the day’s tasks and adds new ones due that day', async () => {
    tasks = [task('b')];
    server();
    renderAt(`/today?date=${D}`);
    const panel = await screen.findByRole('region', { name: 'Tasks for this day' });
    expect(await within(panel).findByText('Task b')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes(`/tasks?for=${D}`))).toBe(true);
    await userEvent.type(within(panel).getByLabelText('New task'), 'Call bank{Enter}');
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.body?.due === D)).toBe(true));
  });
});

describe('Week page', () => {
  it('saves a new week goal with a PUT of the whole week', async () => {
    const monday = mondayOf(today);
    server((c) => {
      if (c.url.includes('/weeks/') && c.method === 'GET')
        return { monday, goals: [], days: Array.from({ length: 7 }, () => []) };
      if (c.url.includes('/weeks/') && c.method === 'PUT') return { monday, ...c.body };
      if (c.url.includes('/stats/range'))
        return {
          from: monday,
          to: addDays(monday, 6),
          days: [dayStat(monday, 80)],
          period: { ...period, score: 80, done: 2, total: 3 },
        };
    });
    renderAt('/week');
    expect(await screen.findByText('80%')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Add to Week goals'), 'Finish unit 3{Enter}');
    await waitFor(() => {
      const put = calls.find((c) => c.method === 'PUT');
      expect((put?.body?.goals as Array<{ title: string }>)?.[0]?.title).toBe('Finish unit 3');
      expect(put?.body?.days).toHaveLength(7);
    });
  });
});

describe('Month page', () => {
  it('lists goals, sets status done with 100% progress, and carries over', async () => {
    const goal = {
      id: 'c'.repeat(24),
      month: today.slice(0, 7),
      title: 'Run 50 km',
      categoryId: null,
      target: '50 km',
      deadline: null,
      status: 'in_progress',
      progress: 40,
    };
    server((c) => {
      if (c.url.includes('/month-goals/carry')) return { items: [] };
      if (c.url.includes('/month-goals') && c.method === 'GET') return { items: [goal] };
      if (c.url.includes('/month-goals/') && c.method === 'PATCH') return { ...goal, ...c.body };
      if (c.url.includes('/stats/range')) return { from: '', to: '', days: [], period };
    });
    renderAt('/month');
    expect(await screen.findByText('Run 50 km')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Run 50 km' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(
        calls.some((c) => c.method === 'PATCH' && c.body?.status === 'done' && c.body.progress === 100),
      ).toBe(true),
    );
    await userEvent.click(screen.getByRole('button', { name: /Bring unfinished goals/ }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('/month-goals/carry'))).toBe(true));
  });
});

describe('Progress page', () => {
  it('shows the scores with their change, streaks and the yearly heatmap', async () => {
    server((c) => {
      if (c.url.includes('/stats/summary'))
        return {
          today,
          streakAt: 60,
          day: { today: 75, yesterday: 60, done: 3, total: 4, missed: 0 },
          week: { ...period, score: 70, total: 10, previous: { ...period, score: 80, total: 9 } },
          month: { ...period, score: 65, total: 30, previous: { ...period, total: 0 } },
          streak: { current: 5, best: 12 },
        };
      if (c.url.includes('/stats/range'))
        return { from: today, to: today, days: [dayStat(today, 75)], period: { ...period, score: 75 } };
      if (c.url.includes('/stats/heatmap'))
        return { year: Number(today.slice(0, 4)), days: [{ date: today, score: 75 }] };
      if (c.url.includes('/stats/streak'))
        return {
          current: 5,
          best: 12,
          streakAt: 60,
          freeDayOn: null,
          today: { date: today, score: 75, onLine: true },
        };
    });
    renderAt('/progress');
    expect(await screen.findByText('Up 15')).toBeInTheDocument();
    expect(screen.getByText('Down 10')).toBeInTheDocument();
    expect(screen.getByText(/No score for last month/)).toBeInTheDocument();
    expect(screen.getByText('5 days in a row')).toBeInTheDocument();
    expect(screen.getByText('Your best is 12 days.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /: 75%$/ })).toBeInTheDocument(); // heatmap cell
  });
});
