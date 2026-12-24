import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthProvider';
import { AppRoutes } from '../App';

const me = {
  id: '1',
  email: 'a@b.co',
  username: 'tester',
  displayName: 'Test User',
  avatarUrl: null,
  bio: null,
  timezone: 'UTC',
  emailVerified: false,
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

type Handler = (url: string, init?: RequestInit) => { status: number; body?: unknown };
function mockFetch(handler: Handler) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const { status, body } = handler(url, init);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => vi.unstubAllGlobals());

/** Answers every other call: an empty day and empty lists in one. */
const empty = {
  date: '2026-12-14',
  notes: '',
  blocks: [],
  score: { score: null, credit: 0, missed: 0, done: 0, total: 0, plannedMin: 0, qualifies: false },
  items: [],
  current: 0,
  best: 0,
  streakAt: 60,
  freeDayOn: null,
  today: { date: '2026-12-14', score: null, onLine: false },
};

describe('auth pages', () => {
  it('shows field errors from zod before calling the API', async () => {
    const fetch = mockFetch(() => ({ status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }));
    renderAt('/login');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled(); // never signed in here: no refresh attempt, no login call
  });

  it('signs in and lands on Today', async () => {
    mockFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }
        : url.includes('/auth/login')
          ? { status: 200, body: { accessToken: 'tok', user: me } }
          : { status: 200, body: empty },
    );
    renderAt('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Plan your day')).toBeInTheDocument();
    expect(screen.getByText(/Confirm your email/)).toBeInTheDocument();
  });

  it('shows the server message on a locked account', async () => {
    mockFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }
        : {
            status: 423,
            body: { code: 'ACCOUNT_LOCKED', message: 'Too many failed attempts. Try again in 15 min.' },
          },
    );
    renderAt('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many failed attempts');
  });

  it('a returning user with a valid refresh cookie skips the login page', async () => {
    localStorage.setItem('lockin-offline-user', JSON.stringify(me));
    mockFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 200, body: { accessToken: 'tok', user: { ...me, emailVerified: true } } }
        : { status: 200, body: empty },
    );
    renderAt('/login');
    expect(await screen.findByText('Plan your day')).toBeInTheDocument();
  });

  it('protects app routes', async () => {
    mockFetch(() => ({ status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }));
    renderAt('/settings');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument());
  });

  it('forgot password → code page with the email filled in → new password', async () => {
    const calls: { url: string; body: unknown }[] = [];
    mockFetch((url, init) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.endsWith('/auth/refresh'))
        return { status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } };
      if (url.endsWith('/auth/forgot-password'))
        return {
          status: 200,
          body: { message: 'If an account exists for that email, a reset code is on its way.' },
        };
      if (url.endsWith('/auth/reset-password'))
        return { status: 200, body: { message: 'Password changed.' } };
      return { status: 404, body: { code: 'NOT_FOUND', message: 'no' } };
    });
    const user = userEvent.setup();
    renderAt('/forgot-password');
    await user.type(await screen.findByLabelText('Email'), 'a@b.co');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/a reset code is on its way/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('a@b.co');
    await user.type(screen.getByLabelText('Code'), '123 456');
    await user.type(screen.getByLabelText('New password'), 'brand new password');
    await user.type(screen.getByLabelText('Repeat password'), 'brand new password');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/auth/reset-password'))).toBe(true));
    expect(calls.find((c) => c.url.endsWith('/auth/reset-password'))!.body).toEqual({
      email: 'a@b.co',
      code: '123456',
      password: 'brand new password',
    });
    expect(await screen.findByText(/Sign in with your new password/)).toBeInTheDocument();
  });

  it('confirms the email with the 6-digit code', async () => {
    localStorage.setItem('lockin-offline-user', JSON.stringify(me));
    let verified = false;
    mockFetch((url, init) => {
      if (url.endsWith('/auth/refresh')) return { status: 200, body: { accessToken: 't', user: me } };
      if (url.endsWith('/auth/verify-email')) {
        expect(JSON.parse(String(init!.body))).toEqual({ email: 'a@b.co', code: '654321' });
        verified = true;
        return { status: 200, body: { user: { ...me, emailVerified: true } } };
      }
      return { status: 200, body: {} };
    });
    const user = userEvent.setup();
    renderAt('/verify-email');
    expect(await screen.findByLabelText('Email')).toHaveValue('a@b.co');
    await user.type(screen.getByLabelText('Code'), '654321');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByText(/You're confirmed/)).toBeInTheDocument();
    expect(verified).toBe(true);
  });
});
