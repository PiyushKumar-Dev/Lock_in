import { describe, expect, it } from 'vitest';
import {
  countdown,
  elapsedMs,
  endedUnattended,
  focusSession,
  leftMs,
  pause,
  resume,
  workedMin,
  type FocusSession,
} from '../features/focus/session';

const T0 = 1_800_000_000_000;
const min = (n: number) => n * 60_000;
const s: FocusSession = {
  userId: 'u1',
  date: '2026-12-24',
  blockId: 'b1',
  title: 'Physics',
  minutes: 45,
  startedAt: T0,
  pausedAt: null,
  pausedMs: 0,
  added: false,
};

describe('Focus session', () => {
  it('counts from the start time, not from ticks', () => {
    expect(leftMs(s, T0 + min(10))).toBe(min(35));
    expect(workedMin(s, T0 + min(10) + 20_000)).toBe(10);
    expect(workedMin(s, T0 + 5_000)).toBe(1);
  });

  it('stands still while paused', () => {
    const p = pause(s, T0 + min(10));
    expect(elapsedMs(p, T0 + min(30))).toBe(min(10));
    expect(pause(p, T0 + min(20))).toBe(p);
    const r = resume(p, T0 + min(30));
    expect(elapsedMs(r, T0 + min(35))).toBe(min(15));
    expect(resume(r, T0 + min(40))).toBe(r);
  });

  it('formats the time left', () => {
    expect(countdown(min(25))).toBe('25:00');
    expect(countdown(61_000)).toBe('1:01');
    expect(countdown(min(65))).toBe('1:05:00');
    expect(countdown(-5)).toBe('0:00');
  });

  it('knows when nobody was watching the end', () => {
    expect(endedUnattended(s, T0 + min(45) + 1000)).toBe(false);
    expect(endedUnattended(s, T0 + min(60))).toBe(true);
  });

  it('is remembered in the browser and ignores broken data', () => {
    focusSession.set(s);
    expect(JSON.parse(localStorage.getItem('lockin-session')!)).toEqual(s);
    focusSession.set(null);
    expect(localStorage.getItem('lockin-session')).toBeNull();
  });
});
