import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { baseMe, renderAt, sent, server } from './util';

const card = (n: number) => ({
  id: String(n).repeat(24),
  username: `friend_${n}`,
  displayName: `Friend ${n}`,
  avatarUrl: null,
});
const profile = (over: object = {}) => ({
  ...card(2),
  bio: 'Exam season',
  visibility: 'friends',
  relation: 'none',
  requestId: null,
  canSeeStats: false,
  stats: {},
  friendCount: 3,
  groupsInCommon: [],
  joinedAt: '2026-11-01T00:00:00.000Z',
  ...over,
});
const group = (over: object = {}) => ({
  id: 'a'.repeat(24),
  name: 'Library crew',
  description: 'Weekday study',
  role: 'owner',
  memberCount: 2,
  inviteCode: 'ABC234',
  createdAt: '2026-12-01T00:00:00.000Z',
  members: [
    {
      user: { ...card(1), id: baseMe.id, username: 'tester', displayName: 'Test User' },
      role: 'owner',
      joinedAt: '2026-12-01T00:00:00.000Z',
    },
    { user: card(2), role: 'member', joinedAt: '2026-12-02T00:00:00.000Z' },
  ],
  ...over,
});

beforeEach(() => vi.unstubAllGlobals());

describe('Friends page', () => {
  it('lists friends with the numbers they share', async () => {
    server(baseMe, {
      'GET /friends/requests': () => ({ items: [] }),
      'GET /friends': () => ({
        items: [
          { user: card(2), since: '2026-12-10T00:00:00Z', today: 72, streak: 5 },
          { user: card(3), since: '2026-12-11T00:00:00Z' },
        ],
      }),
    });
    renderAt('/friends');
    const list = await screen.findByRole('list', { name: 'Friends' });
    const rows = within(list).getAllByRole('listitem');
    expect(within(rows[0]!).getByText('72% today')).toBeInTheDocument();
    expect(within(rows[0]!).getByTitle('5 days in a row')).toBeInTheDocument();
    expect(within(rows[1]!).queryByText(/today/)).toBeNull();
    expect(screen.getByRole('link', { name: /Friend 2/ })).toHaveAttribute('href', '/u/friend_2');
  });

  it('accepts an incoming request and shows the count on the tab', async () => {
    const reqId = 'b'.repeat(24);
    server(baseMe, {
      'GET /friends/requests?direction=in': () => ({
        items: [{ id: reqId, user: card(4), direction: 'in', createdAt: '2026-12-16T00:00:00Z' }],
      }),
      'GET /friends/requests?direction=out': () => ({ items: [] }),
      'POST /friends/requests/': () => ({ id: reqId }),
    });
    renderAt('/friends?tab=requests');
    expect(await screen.findByRole('button', { name: /Requests\s*1/ })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(sent('POST', `/friends/requests/${reqId}/accept`)).toHaveLength(1));
  });

  it('searches and sends a request; offers exact-username add when nothing is found', async () => {
    server(baseMe, {
      'GET /users/search?q=fri': () => ({ items: [card(5)], nextCursor: null }),
      'GET /users/search': () => ({ items: [], nextCursor: null }),
      'POST /friends/requests': () => ({ id: 'c'.repeat(24), status: 'pending' }),
    });
    renderAt('/friends?tab=find');
    await userEvent.type(await screen.findByLabelText('Search people'), 'fri');
    await userEvent.click(await screen.findByRole('button', { name: 'Add Friend 5 as a friend' }));
    await waitFor(() => expect(sent('POST', '/friends/requests')[0]?.body).toEqual({ username: 'friend_5' }));
    expect(await screen.findByText('Request sent')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Search people'));
    await userEvent.type(screen.getByLabelText('Search people'), '@hidden_one');
    await userEvent.click(
      await screen.findByRole('button', { name: /Send a request to @hidden_one anyway/ }),
    );
    await waitFor(() =>
      expect(sent('POST', '/friends/requests').at(-1)?.body).toEqual({ username: 'hidden_one' }),
    );
  });
});

describe('Profile page', () => {
  it('a stranger with a friends-only profile: name only, Add friend', async () => {
    server(baseMe, {
      'GET /users/friend_2': () => profile(),
      'POST /friends/requests': () => ({ id: 'd'.repeat(24), status: 'pending' }),
    });
    renderAt('/u/friend_2');
    expect(await screen.findByRole('heading', { name: 'Friend 2' })).toBeInTheDocument();
    expect(screen.getByText(/shares their progress with friends only/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Shared numbers')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add friend' }));
    await waitFor(() => expect(sent('POST', '/friends/requests')).toHaveLength(1));
  });

  it('a friend: shared numbers, main goal, day plan link, heatmap', async () => {
    server(baseMe, {
      'GET /users/friend_2': () =>
        profile({
          relation: 'friends',
          canSeeStats: true,
          stats: {
            today: { date: '2026-12-16', score: 80 },
            week: { monday: '2026-12-14', score: 64 },
            streak: { current: 6, best: 11 },
            mainGoal: {
              title: 'Clear the exam',
              targetDate: '2026-12-26',
              done: false,
              doneAt: null,
              company: null,
            },
            heatmap: [{ date: '2026-12-15', score: 90 }],
            sharesDayPlan: true,
          },
        }),
    });
    renderAt('/u/friend_2');
    const nums = await screen.findByLabelText('Shared numbers');
    expect(within(nums).getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('day streak')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('Clear the exam')).toBeInTheDocument();
    expect(screen.getByText('10 days left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /plan for today/ })).toHaveAttribute(
      'href',
      '/u/friend_2/day/2026-12-16',
    );
    expect(screen.getByRole('img', { name: /Dec 15.*90%/ })).toBeInTheDocument();
  });

  it('shows a friendly message for an unknown or private profile', async () => {
    server(baseMe, {
      'GET /users/ghost': () =>
        new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'No one with that username' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
    });
    renderAt('/u/ghost');
    expect(await screen.findByText(/or their profile is private/)).toBeInTheDocument();
  });
});

describe('Groups', () => {
  it('creates a group and opens it', async () => {
    server(baseMe, {
      'GET /groups/': () => group(),
      'GET /groups': () => ({ items: [] }),
      'POST /groups': () => group(),
    });
    renderAt('/groups');
    expect(await screen.findByText(/not in a group yet/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Library crew');
    await userEvent.click(screen.getByRole('button', { name: 'Make group' }));
    await waitFor(() =>
      expect(sent('POST', '/groups')[0]?.body).toEqual({ name: 'Library crew', description: '' }),
    );
    expect(await screen.findByRole('button', { name: 'Copy invite link' })).toBeInTheDocument();
    expect(screen.getByText('ABC234')).toBeInTheDocument();
  });

  it('owner sees member controls; a member does not', async () => {
    server(baseMe, { 'GET /groups/': () => group() });
    renderAt(`/groups/${'a'.repeat(24)}`);
    expect(await screen.findByRole('button', { name: 'Remove Friend 2 from the group' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New code' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Friend 2 from the group' }));
    await waitFor(() => expect(sent('DELETE', `/members/${card(2).id}`)).toHaveLength(1));
  });

  it('a member sees no owner controls', async () => {
    server(baseMe, { 'GET /groups/': () => group({ role: 'member' }) });
    renderAt(`/groups/${'a'.repeat(24)}`);
    expect(await screen.findByRole('heading', { name: 'Library crew' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove Friend 2/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New code' })).toBeNull();
  });

  it('an invite link previews the group, then joins', async () => {
    server(baseMe, {
      'GET /groups/invite/ABC234': () => ({
        id: 'a'.repeat(24),
        name: 'Library crew',
        description: '',
        memberCount: 4,
        full: false,
        alreadyMember: false,
      }),
      'POST /groups/join/ABC234': () => group({ role: 'member' }),
      'GET /groups/': () => group({ role: 'member' }),
    });
    renderAt('/join/abc234');
    expect(await screen.findByRole('heading', { name: 'Library crew' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Join group' }));
    await waitFor(() => expect(sent('POST', '/groups/join/ABC234')).toHaveLength(1));
    expect(await screen.findByText('Members')).toBeInTheDocument();
  });
});
