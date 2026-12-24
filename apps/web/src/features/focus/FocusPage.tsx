import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { addDays, nowIn } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { confetti } from '../../components/celebrate/confetti';
import { LockBuddy, LockFace, type Mood } from '../../components/lock/LockBuddy';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { cn } from '../../lib/cn';
import { useNow } from '../../lib/useNow';
import { momentOf } from '../today/moment';
import { ProgressLine } from '../today/ProgressLine';
import { useDayScore } from '../today/useDayScore';
import { HowDidItGo } from './HowDidItGo';
import {
  countdown,
  elapsedMs,
  endedUnattended,
  focusSession,
  leftMs,
  pause,
  resume,
  useFocusResult,
  useFocusSession,
  workedMin,
  type FocusResult,
  type FocusSession,
} from './session';
import { playDone, setSoundOn, soundOn } from './sound';
import { useLockIn } from './useLockIn';
import { useEndSession, useTick } from './useSession';
import { useTabTitle } from './useTabTitle';

/** /focus: the whole screen is the lock. Nothing here can distract, and the way back is one tap. */
export function FocusPage() {
  const { user } = useAuth();
  const session = useFocusSession(user?.id);
  const result = useFocusResult();
  // Leaving the page puts the result away.
  useEffect(() => () => focusSession.set(focusSession.get()), []);
  if (session) return <Timer key={session.blockId} session={session} />;
  if (result) return <Result key={result.at} result={result} />;
  return <Navigate to="/today" replace />;
}

/** Keeps the screen on while the timer runs, so the bell can ring. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let held: WakeLockSentinel | null = null;
    let over = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (over) void l.release();
          else held = l;
        },
        () => {
          /* refused, for example to save the battery */
        },
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask); // the browser lets go when the tab is hidden
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void held?.release();
    };
  }, [on]);
}

const spoken = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)} minutes ${s % 60} seconds left`;
};

/** The time left, with every digit in a cell of its own so the number never wobbles. */
function Digits({ ms }: { ms: number }) {
  const text = countdown(ms);
  return (
    <div
      role="timer"
      aria-label={spoken(ms)}
      className={cn(
        'display flex justify-center leading-none tracking-normal',
        text.length > 5 ? 'text-[min(21vw,17dvh,7rem)]' : 'text-[min(31vw,17dvh,9rem)]',
      )}
    >
      {[...text].map((c, i) => (
        <span key={i} aria-hidden="true" className={cn('text-center', c === ':' ? 'w-[.3em]' : 'w-[.61em]')}>
          {c}
        </span>
      ))}
    </div>
  );
}

const big = 'h-14 rounded-[1.25rem] text-lg font-extrabold sm:h-15';
const solid = 'bg-[#101418] text-white hover:bg-[#262d36]';
const outline = 'border-3 border-[#101418] hover:bg-black/8';

function Timer({ session }: { session: FocusSession }) {
  const { state } = useLocation() as { state: { x: number; y: number } | null };
  const now = useTick(session);
  const left = leftMs(session, now);
  const paused = session.pausedAt != null;
  const ask = !paused && endedUnattended(session, now);
  const timeUp = !paused && !ask && left <= 0;
  const view = useDayScore(session.date, null);
  const end = useEndSession(session);
  const [sound, setSound] = useState(soundOn);
  const [shut, setShut] = useState(false);
  useWakeLock(!paused && !ask);
  useTabTitle(paused ? `Paused: ${session.title}` : `${countdown(left)} ${session.title}`);

  const finish = (minutes: number) =>
    end.finish('done', minutes, { session, minutes, at: Date.now(), wasLocked: view.locked });
  const onTimeUp = useRef(finish);
  useEffect(() => {
    onTimeUp.current = finish;
  });
  useEffect(() => {
    if (!timeUp) return;
    playDone();
    onTimeUp.current(session.minutes);
  }, [timeUp, session.minutes]);
  useEffect(() => {
    const t = setTimeout(() => setShut(true), 180); // the shackle drops once the screen has opened
    return () => clearTimeout(t);
  }, []);

  const done = Math.floor(elapsedMs(session, now) / 60_000);
  const mood: Mood = paused ? 'sleepy' : ask ? 'ready' : 'focus';
  return (
    <main
      className="fixed inset-0 z-40 flex animate-[focus-open_480ms_cubic-bezier(.3,.7,.2,1)] flex-col items-center overflow-hidden bg-paper"
      style={
        state ? ({ '--from-x': `${state.x}px`, '--from-y': `${state.y}px` } as CSSProperties) : undefined
      }
    >
      <div className="absolute inset-x-0 top-0 z-10 flex justify-between p-3 pt-[calc(.75rem+env(safe-area-inset-top))] sm:p-5">
        <Link
          to="/today"
          className="flex h-11 items-center gap-1 rounded-xl pr-3 pl-1.5 text-[17px] font-bold hover:bg-line-2"
        >
          <Icon name="back" className="size-6" />
          Today
        </Link>
        <button
          type="button"
          aria-pressed={sound}
          aria-label="Sound when time is up"
          onClick={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
          className="grid size-11 place-items-center rounded-xl hover:bg-line-2"
        >
          <Icon name={sound ? 'sound' : 'mute'} className="size-6.5" />
        </button>
      </div>

      <svg
        viewBox="0 0 236 180"
        aria-hidden="true"
        className="mt-[max(1.25rem,3dvh)] -mb-3 h-[min(22dvh,11rem)] shrink-0 overflow-visible [@media(max-height:30rem)]:hidden"
        style={{
          transform: `translateY(${shut && !ask ? 0 : -14}%)`,
          transition: 'transform 420ms cubic-bezier(.3,1.7,.5,1)',
        }}
      >
        <path d="M34 230V112a84 84 0 0 1 168 0v118" fill="none" stroke="var(--steel)" strokeWidth="42" />
        <path
          d="M22 230V112A96 96 0 0 1 92 20"
          fill="none"
          stroke="var(--steel-hi)"
          strokeWidth="9"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative flex w-full max-w-2xl flex-1 flex-col overflow-hidden rounded-t-[4rem] bg-accent text-on-accent [@media(max-height:30rem)]:mt-14">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 bg-[color-mix(in_oklab,var(--accent)_45%,var(--accent-edge))] transition-[height] duration-1000 ease-linear"
          style={{
            height: ask
              ? 0
              : `${Math.min(100, (elapsedMs(session, now) / (session.minutes * 60_000)) * 100)}%`,
          }}
        />
        <div className="relative flex flex-1 flex-col items-center justify-evenly px-6 pb-[env(safe-area-inset-bottom)] text-center">
          <LockFace mood={mood} className="w-[min(58vw,26dvh,15rem)] [@media(max-height:30rem)]:hidden" />
          {ask ? (
            <>
              <div>
                <p className="text-lg font-semibold">{session.minutes} min are over</p>
                <h1 className="mt-1 text-4xl leading-tight text-balance break-words">
                  Did you do {session.title}?
                </h1>
              </div>
              <HowDidItGo session={session} onLock />
            </>
          ) : (
            <>
              <div className="w-full">
                <Digits ms={left} />
                <h1 className="mt-3 text-[1.7rem] leading-tight text-balance break-words">{session.title}</h1>
                <p className="mt-1 text-[17px] font-semibold">
                  {paused ? 'Paused' : 'You are locked in'}.{done > 0 && ` ${done} min done.`}
                </p>
              </div>
              <div className="w-full max-w-sm">
                <div className="grid grid-cols-[1fr_1.4fr] gap-3">
                  <button
                    type="button"
                    onClick={() => focusSession.set((paused ? resume : pause)(session, Date.now()))}
                    className={cn(big, paused ? solid : outline)}
                  >
                    {paused ? 'Carry on' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => finish(workedMin(session, Date.now()))}
                    className={cn(big, paused ? outline : solid)}
                  >
                    I'm done
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    paused ? end.cancel() : focusSession.set({ ...session, minutes: session.minutes + 5 })
                  }
                  className="mt-3 h-11 rounded-xl px-3 font-bold underline decoration-2 underline-offset-4 hover:bg-black/8"
                >
                  {paused ? 'Cancel the timer' : '5 more minutes'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/** What you just did, what it did for the day, and the next thing to press. */
function Result({ result }: { result: FocusResult }) {
  const { session, minutes, wasLocked } = result;
  const { user } = useAuth();
  const navigate = useNavigate();
  const lockIn = useLockIn();
  const today = nowIn(user?.timezone ?? 'UTC', useNow(15_000));
  const isToday = session.date === today.date;
  const view = useDayScore(session.date, isToday ? today.minutes : null);
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const block = view.blocks.find((b) => b.id === session.blockId);
  const next = momentOf(view.blocks, view.slots, isToday ? today.minutes : null);
  const crossed = !wasLocked && view.locked;
  const days = streak.data?.today.onLine ? streak.data.current : 0;
  const part = block?.status === 'partial';
  const timeWasUp = leftMs(session, result.at) <= 0;

  useEffect(() => {
    if (crossed) confetti(200);
  }, [crossed]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-5 py-8 text-center">
      <LockBuddy
        mood="happy"
        open={!view.locked}
        label={view.score == null ? undefined : `${view.score}%`}
        className="mt-6 w-56 sm:w-64"
      />
      <div>
        <h1 className="text-[2.6rem] leading-tight">
          {crossed ? 'Today is locked!' : part ? 'Good start!' : 'Nice work!'}
        </h1>
        <p className="mt-1.5 text-lg font-semibold text-balance break-words text-muted">
          {session.title}, {minutes} min.
          {crossed && days > 1 && ` That makes ${days} days in a row.`}
        </p>
      </div>
      <div className="card w-full p-5 text-left">
        <ProgressLine score={view.score} line={view.line} totals={view.totals} open={view.open} />
      </div>
      <div className="flex w-full flex-col gap-2">
        {next ? (
          <>
            <Button
              full
              className="h-14! text-lg!"
              onClick={(e) => {
                const b = next.block;
                view.day.patch(b.id, { startedAt: today.time });
                lockIn(
                  {
                    date: session.date,
                    blockId: b.id,
                    title: b.title || 'Untitled block',
                    minutes: b.plannedMin || 25,
                    added: false,
                  },
                  e,
                );
              }}
            >
              <span className="truncate">Next: {next.block.title || 'Untitled block'}</span>
              <span className="shrink-0 font-semibold">{next.block.plannedMin || 25} min</span>
            </Button>
            <Link
              to="/today"
              className="mt-2 grid h-11 place-items-center rounded-xl font-bold hover:bg-line-2"
            >
              Back to Today
            </Link>
          </>
        ) : (
          <>
            <Button full className="h-14! text-lg!" onClick={() => navigate('/today')}>
              Back to Today
            </Button>
            {isToday && (
              <Link
                to={`/today?date=${addDays(today.date, 1)}`}
                className="mt-2 grid h-11 place-items-center rounded-xl font-bold hover:bg-line-2"
              >
                Plan tomorrow
              </Link>
            )}
          </>
        )}
      </div>
      <p className="flex flex-wrap justify-center gap-x-6 text-[15px] text-muted">
        <button
          type="button"
          className="textlink h-10"
          onClick={() => view.day.patch(session.blockId, { status: part ? 'done' : 'partial' })}
        >
          {part ? 'I did all of it' : 'I did only part of it'}
        </button>
        <button
          type="button"
          className="textlink h-10"
          onClick={() => {
            view.day.patch(session.blockId, { status: 'pending', actualMin: null });
            const now = Date.now();
            focusSession.set({
              ...session,
              minutes: session.minutes + (timeWasUp ? 5 : 0),
              pausedAt: null,
              pausedMs: session.pausedMs + now - (session.pausedAt ?? result.at),
            });
          }}
        >
          {timeWasUp ? '5 more minutes' : 'Keep going'}
        </button>
      </p>
    </main>
  );
}
