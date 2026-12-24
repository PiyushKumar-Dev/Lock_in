import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { nowIn } from '@lockin/shared';
import { LiveDemo } from '../features/home/LiveDemo';
import { setAccessToken } from '../api/client';
import { focusSession } from '../features/focus/session';
import { baseMe, renderAt, sent, server } from './util';

/* The lock: the start button, its timer, and the locks a streak earns. */

const today = nowIn('UTC').date;
const block = (id: string, over: object = {}) => ({
  id: id.repeat(24),
  title: `Block ${id}`,
  categoryId: null,
  plannedMin: 45,
  actualMin: null,
  fixedStart: null,
  startedAt: null,
  status: 'pending',
  notes: '',
  position: 0,
  ...over,
});
const day = (blocks: object[]) => ({
  date: today,
  notes: '',
  blocks,
  score: { score: 0, credit: 0, missed: 0, done: 0, total: 1, plannedMin: 45, qualifies: false },
});
const streak = (current: number, best: number) => ({
  current,
  best,
  streakAt: 60,
  freeDayOn: null,
  today: { date: today, score: 0, onLine: false },
});

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  focusSession.set(null);
  setAccessToken(null);
});

describe('The lock on Today', () => {
  it('offers the next block, and pressing it starts the timer and saves the start', async () => {
    server(baseMe, { [`GET /days/${today}`]: () => day([block('a')]) });
    renderAt('/today');
    await userEvent.click(await screen.findByRole('button', { name: 'Lock in on Block a, 45 minutes' }));
    expect(await screen.findByText(/^4[45]:\d\d$/)).toBeInTheDocument();
    expect(focusSession.get()).toMatchObject({ blockId: 'a'.repeat(24), minutes: 45, added: false });
    await waitFor(() =>
      expect(sent('PATCH', `/days/${today}/blocks/`)[0]?.body).toEqual({
        startedAt: expect.stringMatching(/^\d\d:\d\d$/),
      }),
    );
  });

  it('without a plan, asks what you are locking in on and puts it on the plan', async () => {
    server(baseMe);
    renderAt('/today');
    await userEvent.type(await screen.findByLabelText('What are you locking in on?'), 'Guitar');
    await userEvent.click(screen.getByRole('button', { name: 'Lock in on Guitar, 25 minutes' }));
    await waitFor(() =>
      expect(sent('POST', `/days/${today}/blocks`)[0]?.body).toMatchObject({
        title: 'Guitar',
        plannedMin: 25,
      }),
    );
  });
});

describe('Locks', () => {
  it('announces a lock the streak just earned, once, and puts it on', async () => {
    localStorage.setItem(`lockin-best-${baseMe.id}`, '2');
    server(baseMe, { 'GET /stats/streak': () => streak(3, 3) });
    renderAt('/friends');
    const sheet = await screen.findByRole('dialog', { name: 'You earned a new lock' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Use Tiger' }));
    await waitFor(() => expect(sent('PATCH', '/me/settings')[0]?.body).toEqual({ lock: 'tiger' }));
    expect(localStorage.getItem(`lockin-best-${baseMe.id}`)).toBe('3');
    expect(screen.queryByRole('dialog', { name: 'You earned a new lock' })).toBeNull();
  });

  it('says nothing about old locks on a browser that has not seen this person', async () => {
    server(baseMe, { 'GET /stats/streak': () => streak(1, 9) });
    renderAt('/friends');
    await waitFor(() => expect(localStorage.getItem(`lockin-best-${baseMe.id}`)).toBe('9'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('colours the app in the lock you chose', async () => {
    server({ ...baseMe, settings: { ...baseMe.settings, lock: 'sky' } } as typeof baseMe);
    renderAt('/friends');
    await screen.findByRole('heading', { name: 'Friends' });
    expect(document.documentElement.dataset.lock).toBe('sky');
  });
});

describe('Opening the app', () => {
  it('shows the app before the session is renewed, and requests wait for it', async () => {
    let renew!: (r: Response) => void;
    server(baseMe, { 'POST /auth/refresh': () => ({}) });
    const answer = fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) =>
        url.endsWith('/auth/refresh') ? new Promise<Response>((r) => (renew = r)) : answer(url, init),
      ),
    );
    renderAt('/friends');
    expect(await screen.findByRole('heading', { name: 'Friends' })).toBeInTheDocument();
    expect(sent('GET', '/friends')).toHaveLength(0);
    renew(new Response(JSON.stringify({ accessToken: 't', user: baseMe }), { status: 200 }));
    await waitFor(() => expect(sent('GET', '/friends').length).toBeGreaterThan(0));
  });

  it('a server error keeps you signed in; an ended session signs you out', async () => {
    server(baseMe, { 'POST /auth/refresh': () => new Response('{}', { status: 503 }) });
    const first = renderAt('/friends');
    expect(await screen.findByRole('heading', { name: 'Friends' })).toBeInTheDocument();
    await waitFor(() => expect(sent('GET', '/friends').length).toBeGreaterThan(0));
    expect(localStorage.getItem('lockin-offline-user')).not.toBeNull();
    first.unmount();

    server(baseMe, { 'POST /auth/refresh': () => new Response('{}', { status: 401 }) });
    renderAt('/friends');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(localStorage.getItem('lockin-offline-user')).toBeNull();
  });
});

describe('Front page lock', () => {
  it('locks a day each time you press it', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    render(<LiveDemo />);
    await userEvent.click(screen.getByRole('button', { name: 'Lock in' }));
    expect(screen.getByRole('button', { name: '25 minutes left' })).toBeDisabled();
    expect(await screen.findByText(/^1 day in a row/, {}, { timeout: 4000 })).toBeInTheDocument();
  });
});

describe('A plan that did not load', () => {
  it('says so instead of showing an empty day, and tries again', async () => {
    let up = false;
    server(baseMe, {
      [`GET /days/${today}`]: () =>
        up ? day([block('a')]) : new Response('{"code":"INTERNAL","message":"x"}', { status: 500 }),
    });
    renderAt('/today');
    expect(await screen.findByRole('heading', { name: "Your plan didn't load" })).toBeInTheDocument();
    expect(screen.queryByText('Plan your day')).toBeNull();
    up = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Open Block a' })).toBeInTheDocument();
  });
});
