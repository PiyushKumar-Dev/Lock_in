import { useCallback, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { focusSession, type FocusSession } from './session';
import { playClick } from './sound';

/** Opens the full-screen timer. It grows out of the lock you pressed. */
export function useOpenTimer() {
  const navigate = useNavigate();
  return useCallback(
    (e?: MouseEvent<HTMLElement>) => {
      const r = e?.currentTarget.getBoundingClientRect();
      navigate('/focus', {
        state: r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height * 0.65) },
      });
    },
    [navigate],
  );
}

/** Starts the timer for a block. The caller has already put the block (and its start time) on the day. */
export function useLockIn() {
  const { user } = useAuth();
  const open = useOpenTimer();
  return useCallback(
    (
      b: Pick<FocusSession, 'date' | 'blockId' | 'title' | 'minutes' | 'added'>,
      e?: MouseEvent<HTMLElement>,
    ) => {
      if (!user) return;
      focusSession.set({
        ...b,
        userId: user.id,
        minutes: Math.max(1, b.minutes),
        startedAt: Date.now(),
        pausedAt: null,
        pausedMs: 0,
      });
      playClick();
      open(e);
    },
    [user, open],
  );
}
