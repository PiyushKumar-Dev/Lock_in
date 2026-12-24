import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { api, setAccessToken, SLOW_MS } from '../api/client';
import { ServerWakeNotice } from '../components/ServerWakeNotice';

beforeEach(() => setAccessToken('t')); // signed in, so requests don't stop to renew the session
afterEach(() => {
  setAccessToken(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('waking-up notice', () => {
  it('appears while a request is slow and goes away when it answers', async () => {
    vi.useFakeTimers();
    let answer!: (r: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((r) => (answer = r))),
    );
    render(<ServerWakeNotice />);
    const pending = api('/stats/streak');

    act(() => vi.advanceTimersByTime(SLOW_MS - 100));
    expect(screen.queryByText(/Waking up the server/)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('status')).toHaveTextContent('Waking up the server');

    await act(async () => {
      answer(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
      await pending;
    });
    expect(screen.queryByText(/Waking up the server/)).not.toBeInTheDocument();
  });

  it('a quick answer never shows it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    );
    render(<ServerWakeNotice />);
    await act(() => api('/stats/streak'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
