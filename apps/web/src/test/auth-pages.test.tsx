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

describe('auth pages', () => {
  it('shows field errors from zod before calling the API', async () => {
    const fetch = mockFetch(() => ({ status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }));
    renderAt('/login');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1); // only the initial refresh attempt
  });

  it('signs in and lands on Today', async () => {
    mockFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }
        : url.includes('/auth/login')
          ? { status: 200, body: { accessToken: 'tok', user: me } }
          : { status: 200, body: { items: [] } },
    );
    renderAt('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('No plan for this day yet')).toBeInTheDocument();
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
    mockFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 200, body: { accessToken: 'tok', user: { ...me, emailVerified: true } } }
        : { status: 200, body: { items: [] } },
    );
    renderAt('/login');
    expect(await screen.findByText('No plan for this day yet')).toBeInTheDocument();
  });

  it('protects app routes', async () => {
    mockFetch(() => ({ status: 401, body: { code: 'UNAUTHORIZED', message: 'no' } }));
    renderAt('/settings');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument());
  });
});
