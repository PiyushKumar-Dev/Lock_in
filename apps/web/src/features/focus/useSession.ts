import { useEffect, useState } from 'react';
import { useDay } from '../today/useDay';
import { focusSession, leftMs, type FocusResult, type FocusSession } from './session';

/** The time, once a second, on the second. It stands still while the session is paused. */
export function useTick(session: FocusSession): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      if (session.pausedAt) return;
      const rest = ((leftMs(session, n) % 1000) + 1000) % 1000;
      timer = setTimeout(tick, (rest || 1000) + 5);
    };
    timer = setTimeout(tick, 0);
    // A phone that was locked stops the clock: catch up the moment it is opened again.
    const wake = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [session]);
  return now;
}

/** The ways a session can end. Each one writes the result to the block and closes the timer. */
export function useEndSession(s: FocusSession) {
  const day = useDay(s.date);
  const block = day.day.blocks.find((b) => b.id === s.blockId);
  return {
    /** `result` opens the "you did it" screen on the timer page. */
    finish(status: 'done' | 'partial', minutes: number, result: FocusResult | null = null) {
      day.patch(s.blockId, { status, actualMin: minutes });
      focusSession.set(null, result);
    },
    /** As if the lock was never pressed. */
    cancel() {
      focusSession.set(null);
      if (s.added) day.remove(s.blockId);
      else day.patch(s.blockId, { startedAt: null });
    },
    /** "I didn't do it": a block with a clock time is missed, any other can still be done later. */
    skip() {
      if (block?.fixedStart && !s.added) day.patch(s.blockId, { status: 'missed', startedAt: null });
      else this.cancel();
    },
  };
}
