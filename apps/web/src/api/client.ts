import type { ApiError, AuthResponse } from '@lockin/shared';

const BASE = import.meta.env.VITE_API_BASE ?? '/api/v1';

/** The access token lives only in memory (never localStorage), so XSS can't read it from storage. */
let accessToken: string | null = null;
let onSessionEnded: (() => void) | null = null;

export const setAccessToken = (t: string | null) => {
  accessToken = t;
};
export const getAccessToken = () => accessToken;
export const onSessionEnd = (fn: () => void) => {
  onSessionEnded = fn;
};

export class HttpError extends Error implements ApiError {
  constructor(
    public status: number,
    public code: ApiError['code'],
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (body ?? {}) as Partial<ApiError>;
    throw new HttpError(res.status, e.code ?? 'INTERNAL', e.message ?? 'Something went wrong', e.fields);
  }
  return body as T;
}

/*
 * Slow-server notice. The API runs on Render's free plan, which sleeps after ~15 idle minutes and takes
 * up to a minute to wake. Every request goes through `send`, which counts requests that have been
 * waiting longer than SLOW_MS; <ServerWakeNotice> reads that through useServerWaking() and explains the
 * wait instead of leaving a spinner that looks stuck.
 */
export const SLOW_MS = 3000;
let slowCount = 0;
const slowListeners = new Set<() => void>();
const emitSlow = () => slowListeners.forEach((l) => l());
export const serverWaking = {
  subscribe(fn: () => void) {
    slowListeners.add(fn);
    return () => {
      slowListeners.delete(fn);
    };
  },
  get: () => slowCount > 0,
};

async function send(url: string, init: RequestInit): Promise<Response> {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    slowCount++;
    emitSlow();
  }, SLOW_MS);
  try {
    return await fetch(url, init);
  } finally {
    clearTimeout(timer);
    if (slow) {
      slowCount--;
      emitSlow();
    }
  }
}

let refreshing: Promise<AuthResponse | null> | null = null;
/** true when the last refresh got no real answer (no network, or a server error), so the session may be fine. */
let refreshFailed = false;
export const lastRefreshFailed = () => refreshFailed;

/**
 * Exchanges the httpOnly refresh cookie for a new access token.
 * Single-flight inside the tab, and serialised across tabs with the Web Locks API, because the
 * server treats a reused (already rotated) refresh token as theft and revokes the session.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    const run = async () => {
      refreshFailed = false;
      let res: Response;
      try {
        // keepalive: the new cookie still arrives when the page is closed or reloaded before the answer.
        res = await send(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', keepalive: true });
      } catch {
        refreshFailed = true; // no answer at all: offline, or the server is unreachable
        return null;
      }
      if (!res.ok) {
        refreshFailed = res.status >= 500 || res.status === 429;
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setAccessToken(data.accessToken);
      return data;
    };
    try {
      return navigator.locks ? await navigator.locks.request('lockin-refresh', run) : await run();
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
  retry = true,
): Promise<T> {
  const { json, headers, ...rest } = init;
  // The app opens before the session is renewed, so a request without a token waits for that first.
  if (!accessToken && !path.startsWith('/auth/') && !(await refreshSession()) && !refreshFailed) {
    onSessionEnded?.();
    throw new HttpError(401, 'UNAUTHORIZED', 'Please sign in again');
  }
  const res = await send(`${BASE}${path}`, {
    credentials: 'include',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined && { 'Content-Type': 'application/json' }),
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  // Public /auth routes answer 401 for bad credentials, so only signed-in ones retry after a refresh.
  if (res.status === 401 && retry && (!path.startsWith('/auth/') || path === '/auth/change-password')) {
    const session = await refreshSession();
    if (session) return api<T>(path, init, false);
    if (!refreshFailed) {
      setAccessToken(null);
      onSessionEnded?.();
    }
  }
  return parse<T>(res);
}
