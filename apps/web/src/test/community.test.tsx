import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { baseMe, renderAt, sent, server } from './util';

const card = (n: number, over: object = {}) => ({
  id: String(n).repeat(24),
  username: `friend_${n}`,
  displayName: `Friend ${n}`,
  avatarUrl: null,
  ...over,
});
const meCard = card(1, { username: 'tester', displayName: 'Test User' });
const row = (n: number, over: object = {}) => ({
  rank: n,
  user: card(n + 1),
  cs: 90 - n * 5,
  activeDays: 5,
  streak: 10 - n,
  delta: 2.5,
  spark: [80, null, 90, 100, 70, 85, 95],
  me: false,
  ...over,
});
const board = (over: object = {}) => ({
  scope: 'friends',
  period: 'week',
  groupId: null,
  rows: [],
  me: null,
  notListed: null,
  total: 0,
  nextCursor: null,
  updatedAt: '2026-12-17T06:00:00.000Z',
  ...over,
});
const event = (over: object = {}) => ({
  id: 'e'.repeat(24),
  user: card(2),
  type: 'streak',
  payload: { days: 7 },
  createdAt: new Date().toISOString(),
  reactions: { '👏': 2, '🔥': 0, '💪': 0 },
  myReaction: null,
  mine: false,
  ...over,
});

beforeEach(() => vi.unstubAllGlobals());

describe('Leaderboard page', () => {
  it('puts the first three on steps, then the rows with changes, sparklines and what is missing for a place', async () => {
    const mine = row(4, { user: meCard, me: true, delta: -3.2 });
    server(baseMe, {
      'GET /leaderboards': () =>
        board({
          rows: [row(1), row(2), row(3), mine, row(5, { rank: null, cs: null, activeDays: 1, delta: null })],
          me: mine,
          total: 5,
        }),
    });
    renderAt('/leaderboard');
    const list = await screen.findByRole('list', { name: 'Leaderboard' });
    const steps = within(screen.getByRole('list', { name: 'First three' })).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(within(steps[0]!).getByText('85.0')).toBeInTheDocument();
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('aria-current', 'true');
    expect(within(rows[0]!).getByText('You')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('3.2')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('img', { name: /last 7 days: 80%, no score/ })).toBeInTheDocument();
    expect(within(rows[1]!).getByText('1 of 3 days to get a place')).toBeInTheDocument();
    expect(screen.getByText("You're 5.0 points behind Friend.")).toBeInTheDocument();
    expect(sent('GET', '/leaderboards?scope=friends&period=week')).toHaveLength(1);
  });

  it('switches period and board, and pins your row when it is not on the page', async () => {
    const mine = row(60, { user: meCard, me: true });
    server(baseMe, {
      'GET /groups': () => ({
        items: [{ id: 'a'.repeat(24), name: 'Library crew', role: 'member', memberCount: 3, createdAt: '' }],
      }),
      'GET /leaderboards': () => board({ rows: [row(1)], me: mine, total: 60, nextCursor: '50' }),
    });
    renderAt('/leaderboard');
    await screen.findByRole('list', { name: 'Leaderboard' });
    expect(within(screen.getByRole('list', { name: 'Your position' })).getByText('You')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'All time' }));
    await waitFor(() => expect(sent('GET', 'period=all')).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: 'Global' }));
    await waitFor(() => expect(sent('GET', 'scope=global&period=all')).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: 'Library crew' }));
    await waitFor(() =>
      expect(sent('GET', `scope=group&period=all&groupId=${'a'.repeat(24)}`)).toHaveLength(1),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(sent('GET', 'cursor=50')).toHaveLength(1));
  });

  it('explains why you are missing and offers an invite link when alone', async () => {
    server(
      { ...baseMe, emailVerified: false },
      { 'GET /leaderboards': () => board({ notListed: 'unverified' }) },
    );
    renderAt('/leaderboard');
    expect(await screen.findByText(/confirm your email first/)).toBeInTheDocument();
    expect(screen.getByText(/It's just you so far/)).toBeInTheDocument();
    expect(screen.getByText(/\/u\/tester$/)).toBeInTheDocument();
  });
});

describe('Activity feed', () => {
  it('describes events and toggles a reaction', async () => {
    server(baseMe, {
      'GET /friends/requests': () => ({ items: [] }),
      'GET /feed': () => ({
        items: [
          event(),
          event({
            id: 'f'.repeat(24),
            type: 'goal_achieved',
            payload: { title: 'Pass the exam', company: null },
            mine: true,
            user: meCard,
          }),
        ],
        nextCursor: null,
      }),
      'POST /events': () => new Response(null, { status: 204 }),
      'DELETE /events': () => new Response(null, { status: 204 }),
    });
    renderAt('/friends?tab=activity');
    expect(await screen.findByText(/locked 7 days in a row/)).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Pass the exam')).toBeInTheDocument();
    const fire = screen.getAllByRole('button', { name: 'Fire' })[0]!;
    await userEvent.click(fire);
    expect(sent('POST', `/events/${'e'.repeat(24)}/react`)[0]!.body).toEqual({ emoji: '🔥' });
    const pressed = await screen.findByRole('button', { name: 'Fire, 1' });
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(pressed);
    await waitFor(() => expect(sent('DELETE', '/react')).toHaveLength(1));
  });
});

describe('Notification bell', () => {
  it('shows the unread count, lists notifications and marks them read', async () => {
    server(baseMe, {
      'GET /notifications/unread-count': () => ({ count: 2 }),
      'GET /notifications': () => ({
        items: [
          {
            id: 'n'.repeat(24),
            type: 'passed_you',
            actor: card(3),
            payload: { period: 'week' },
            read: false,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'm'.repeat(24),
            type: 'streak_risk',
            actor: null,
            payload: { streak: 6, score: 40, freeDayOn: '2026-12-22' },
            read: false,
            createdAt: new Date().toISOString(),
          },
        ],
        nextCursor: null,
      }),
      'POST /notifications/read': () => new Response(null, { status: 204 }),
    });
    renderAt('/today');
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    await userEvent.click(bell);
    expect(await screen.findByText("Friend 3 passed you on this week's leaderboard")).toBeInTheDocument();
    expect(screen.getByText('Today is at 40%. Lock it to keep your 6 days in a row.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(sent('POST', '/notifications/read')[0]!.body).toEqual({ all: true });
    await userEvent.click(screen.getByText("Friend 3 passed you on this week's leaderboard"));
    expect(await screen.findByRole('heading', { name: 'Leaderboard' })).toBeInTheDocument();
  });
});
