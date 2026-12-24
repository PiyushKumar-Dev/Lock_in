import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { baseMe, renderAt, sent, server } from './util';

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const report = (over: object = {}) => ({
  period: 'week',
  from: '2026-12-14',
  to: '2026-12-16',
  days: [
    { date: '2026-12-14', score: 80 },
    { date: '2026-12-15', score: null },
    { date: '2026-12-16', score: 60 },
  ],
  summary: { average: 70, activeDays: 2, best: { date: '2026-12-14', score: 80 } },
  previous: { average: 55, activeDays: 4, best: null },
  ...over,
});
const profile = (over: object = {}) => ({
  id: '2'.repeat(24),
  username: 'friend_2',
  displayName: 'Friend Two',
  avatarUrl: null,
  bio: null,
  country: 'IN',
  visibility: 'friends',
  relation: 'friends',
  requestId: null,
  canSeeStats: true,
  stats: { about: { role: 'student', focus: 'JEE' }, heatmap: [], sharesDayPlan: false },
  friendCount: 1,
  groupsInCommon: [],
  joinedAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

describe('Show password', () => {
  it.each([
    ['/login', 'Password'],
    ['/signup', 'Password'],
  ])('%s: the eye button shows and hides what you typed, without submitting', async (path, label) => {
    vi.stubGlobal('fetch', vi.fn());
    renderAt(path);
    const box = await screen.findByLabelText(label);
    await userEvent.type(box, 'hunter22');
    expect(box).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(box).toHaveAttribute('type', 'text');
    expect(box).toHaveValue('hunter22');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(box).toHaveAttribute('type', 'password');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Profile', () => {
  it('shows what a friend works on, and their report next to yours', async () => {
    server(baseMe, {
      'GET /users/friend_2/report': () => report(),
      'GET /users/tester/report': () =>
        report({ summary: { average: 42, activeDays: 1, best: { date: '2026-12-14', score: 42 } } }),
      'GET /users/friend_2': () => profile(),
    });
    renderAt('/u/friend_2');
    expect(await screen.findByText(/JEE.*India/)).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Report' });
    const theirs = await within(card).findByRole('row', { name: /^Friend/ });
    expect(theirs).toHaveTextContent('70%2 of 380%55%');
    expect(await within(card).findByRole('row', { name: /^You 42%/ })).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: /No score/ })).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'This month' }));
    await waitFor(() => expect(sent('GET', '/users/friend_2/report?period=month')).toHaveLength(1));
  });

  it('no report when the daily history is not shared; private friends say so', async () => {
    server(baseMe, {
      'GET /users/friend_2': () => profile({ canSeeStats: false, stats: {}, visibility: 'private' }),
    });
    renderAt('/u/friend_2');
    expect(await screen.findByText('Friend keeps their progress private')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Report' })).toBeNull();
    expect(sent('GET', '/report')).toHaveLength(0);
  });

  it('your own profile lets you choose who sees your progress', async () => {
    server(baseMe, {
      'GET /users/tester': () => profile({ username: 'tester', relation: 'self', stats: {} }),
    });
    renderAt('/u/tester');
    expect(await screen.findByRole('radio', { name: /^Friends only/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /^Everyone/ }));
    await waitFor(() => expect(sent('PATCH', '/me/privacy')[0]?.body).toEqual({ profile: 'public' }));
  });
});

describe('Country leaderboard', () => {
  it('asks for a country first, then shows its board', async () => {
    const me = { ...baseMe };
    server(me, { 'PATCH /me': (c) => ({ ...me, ...(c.body as object) }) });
    renderAt('/leaderboard');
    await userEvent.click(await screen.findByRole('button', { name: 'My country' }));
    const pick = screen.getByLabelText(/Which country/);
    expect(sent('GET', 'scope=country')).toHaveLength(0);
    await userEvent.selectOptions(pick, 'India');
    await userEvent.click(screen.getByRole('button', { name: 'Show leaderboard' }));
    await waitFor(() => expect(sent('PATCH', '/me')[0]?.body).toEqual({ country: 'IN' }));
    expect(await screen.findByRole('button', { name: 'India' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(sent('GET', 'scope=country&period=week')).toHaveLength(1));
  });
});
