import { useSyncExternalStore } from 'react';

/*
 * The running focus session. It lives in this browser (localStorage), so a reload, a closed tab or a trip to
 * another page never loses the timer: the time left is always worked out from the moment it started. The
 * block itself (start time, then minutes and result) is saved on the server like any other change.
 */
export interface FocusSession {
  userId: string;
  /** The day the block belongs to, and the block. */
  date: string;
  blockId: string;
  title: string;
  /** How long this session runs, including any "5 more minutes". */
  minutes: number;
  /** The block was made by pressing the lock without a plan, so cancelling the timer removes it again. */
  added: boolean;
  /** Epoch milliseconds. */
  startedAt: number;
  pausedAt: number | null;
  /** Milliseconds paused before the current pause. */
  pausedMs: number;
}

const KEY = 'lockin-session';
const MIN = 60_000;

export const elapsedMs = (s: FocusSession, now: number) =>
  Math.max(0, (s.pausedAt ?? now) - s.startedAt - s.pausedMs);
export const leftMs = (s: FocusSession, now: number) => s.minutes * MIN - elapsedMs(s, now);
/** Whole minutes worked, for the block's "actual minutes": at least 1, and never more than the timer ran. */
export const workedMin = (s: FocusSession, now: number) =>
  Math.min(s.minutes, Math.max(1, Math.round(elapsedMs(s, now) / MIN)));

export const pause = (s: FocusSession, now: number): FocusSession =>
  s.pausedAt ? s : { ...s, pausedAt: now };
export const resume = (s: FocusSession, now: number): FocusSession =>
  s.pausedAt ? { ...s, pausedAt: null, pausedMs: s.pausedMs + now - s.pausedAt } : s;

/** "24:59", or "1:05:00" from an hour up. Rounds up, so a fresh 25 minutes reads 25:00. */
export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * A timer that ran out while the app was open ends by itself. If it ran out long ago (phone locked, tab
 * closed), nobody was watching, so the app asks how it went instead of assuming.
 */
export const UNATTENDED_MS = 2 * MIN;
export const endedUnattended = (s: FocusSession, now: number) => leftMs(s, now) < -UNATTENDED_MS;

/** How a session ended, for the screen the timer shows afterwards. */
export interface FocusResult {
  session: FocusSession;
  minutes: number;
  /** Epoch milliseconds. */
  at: number;
  /** Whether the day had already reached the line. */
  wasLocked: boolean;
}

/* Store */

let result: FocusResult | null = null;
let cache: FocusSession | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function read(): FocusSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as FocusSession | null;
    return s && s.blockId && s.startedAt > 0 && s.minutes > 0 ? s : null;
  } catch {
    return null;
  }
}

export const focusSession = {
  get(): FocusSession | null {
    if (cache === undefined) cache = read();
    return cache;
  },
  set(s: FocusSession | null, end: FocusResult | null = null) {
    cache = s;
    result = end;
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: the session lasts until the tab closes */
    }
    emit();
  },
  /** The block was finished or deleted somewhere else, so there is nothing left to time. */
  endFor(blockId: string) {
    if (this.get()?.blockId === blockId) this.set(null);
  },
  /** That day got another plan, so the block is gone. */
  endOn(date: string) {
    if (this.get()?.date === date) this.set(null);
  },
  subscribe(l: () => void) {
    listeners.add(l);
    // The same session shows in every open tab.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY && e.key !== null) return;
      cache = undefined;
      l();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener('storage', onStorage);
    };
  },
};

/** The running session of the signed-in person, or null. */
export function useFocusSession(userId: string | undefined): FocusSession | null {
  const s = useSyncExternalStore(focusSession.subscribe, focusSession.get, () => null);
  return s && s.userId === userId ? s : null;
}

/** The session that just ended, until the next one starts or the timer page is left. */
export const useFocusResult = () =>
  useSyncExternalStore(
    focusSession.subscribe,
    () => result,
    () => null,
  );
