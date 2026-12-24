import { useEffect, useRef } from 'react';
import { useToast } from '../feedback/Toast';
import { useTabTitle } from '../../features/focus/useTabTitle';
import {
  countdown,
  endedUnattended,
  focusSession,
  leftMs,
  type FocusSession,
} from '../../features/focus/session';
import { playDone } from '../../features/focus/sound';
import { useOpenTimer } from '../../features/focus/useLockIn';
import { useEndSession, useTick } from '../../features/focus/useSession';
import { MiniLock } from '../ui/Icon';

/**
 * Keeps the timer honest while you look at another page: the time shows in the browser tab, and when it is
 * up the bell rings and the block is marked done. With `card` it is also shown in the side menu.
 */
export function RunningTimer({ session, card }: { session: FocusSession; card?: boolean }) {
  const now = useTick(session);
  const end = useEndSession(session);
  const toast = useToast();
  const open = useOpenTimer();
  const left = leftMs(session, now);
  const ask = endedUnattended(session, now);
  const timeUp = !session.pausedAt && !ask && left <= 0;
  const text = session.pausedAt ? 'Paused' : ask ? 'Time is up' : countdown(left);
  useTabTitle(`${text} ${session.title}`);

  const finish = useRef(() => {});
  useEffect(() => {
    finish.current = () => {
      if (focusSession.get()?.blockId !== session.blockId) return;
      playDone();
      end.finish('done', session.minutes);
      toast.show(`Time is up. ${session.title} is done.`, { ms: 10_000 });
    };
  });
  useEffect(() => {
    if (timeUp) finish.current();
  }, [timeUp]);

  if (!card) return null;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={`Open the timer for ${session.title}`}
      className="push mb-3 flex items-center gap-3 rounded-2xl bg-accent px-3.5 py-2.5 text-left text-on-accent [--push-edge:var(--accent-edge)]"
    >
      <MiniLock className="size-6" />
      <span className="min-w-0 flex-1">
        <span className="display block text-xl leading-tight">{text}</span>
        <span className="block truncate text-sm font-semibold">{session.title}</span>
      </span>
    </button>
  );
}
