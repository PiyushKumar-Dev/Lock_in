import { useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { addDays, nowIn, type BlockDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { hours } from '../../lib/hours';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { LockButton } from '../../components/lock/LockButton';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { cn } from '../../lib/cn';
import { clock } from '../../lib/dates';
import { useNow } from '../../lib/useNow';
import { useCategories } from '../sections/useCategories';
import { categoryFor } from '../today/QuickAdd';
import { indexFor, momentOf, type Moment } from '../today/moment';
import { useDayScore } from '../today/useDayScore';
import { HowDidItGo } from './HowDidItGo';
import { countdown, endedUnattended, leftMs, useFocusSession, type FocusSession } from './session';
import { useLockIn, useOpenTimer } from './useLockIn';
import { useTick } from './useSession';

const LENGTHS = [25, 45, 60, 90].map((m) => ({ value: m, label: `${m}`, name: `${m} minutes` }));
const DEFAULT_LENGTH = 25;

type Press = MouseEvent<HTMLButtonElement>;
interface Idea {
  title: string;
  categoryId: string | null;
}

function Heading({ over, children }: { over?: ReactNode; children: ReactNode }) {
  return (
    <>
      {over && <p className="text-[17px] font-semibold text-muted">{over}</p>}
      <h2 className="display mt-0.5 text-[2rem] leading-[1.1] text-balance break-words lg:text-[2.5rem]">
        {children}
      </h2>
    </>
  );
}

const when = ({ kind, slot }: Moment) =>
  kind === 'now'
    ? `Now, until ${clock(slot.end)}`
    : kind === 'next'
      ? `Next, at ${clock(slot.start)}`
      : kind === 'late'
        ? `Was planned for ${clock(slot.start)}`
        : 'Up next';

/** Names to offer when locking in without a plan: the rest of today, your own sections, then yesterday. */
function useIdeas(date: string, blocks: readonly BlockDto[], skip?: string): Idea[] {
  const { items: categories } = useCategories();
  const before = addDays(date, -1);
  const yesterday = useQuery({ queryKey: qk.day(before), queryFn: () => planningApi.day(before) });
  const old = yesterday.data?.blocks;
  return useMemo(() => {
    const seen = new Map<string, Idea>();
    for (const x of [
      ...blocks.filter((b) => b.status === 'pending' && b.id !== skip),
      ...categories.filter((c) => c.inSidebar).map((c) => ({ title: c.name, categoryId: c.id })),
      ...(old ?? []),
    ]) {
      const key = x.title.trim().toLowerCase();
      if (key && !seen.has(key)) seen.set(key, { title: x.title.trim(), categoryId: x.categoryId });
    }
    return [...seen.values()].slice(0, 6);
  }, [blocks, categories, old, skip]);
}

/**
 * The one thing to do: a lock to press. It offers the block that is on now, else the next one, and
 * "something else" for locking in without a plan. Pressing it opens the timer, which does the rest.
 */
export function NextUp({
  date,
  time,
  nowMin,
  view,
  className,
}: {
  /** Today, and the time now, in the person's own time zone. */
  date: string;
  time: string;
  nowMin: number;
  view: ReturnType<typeof useDayScore>;
  className?: string;
}) {
  const { user } = useAuth();
  const session = useFocusSession(user?.id);
  const navigate = useNavigate();
  const lockIn = useLockIn();
  const [free, setFree] = useState(false);
  const { blocks, slots, day, score, locked } = view;
  const moment = momentOf(blocks, slots, nowMin);
  const box = cn('text-center', className);

  if (session) return <Session session={session} className={box} />;

  const startBlock = (b: BlockDto, e: Press) => {
    day.patch(b.id, { startedAt: time });
    const title = b.title || 'Untitled block';
    lockIn({ date, blockId: b.id, title, minutes: b.plannedMin || DEFAULT_LENGTH, added: false }, e);
  };
  const startFree = (idea: Idea, plannedMin: number, e: Press) => {
    const planned = blocks.find(
      (b) => b.status === 'pending' && b.title.trim().toLowerCase() === idea.title.toLowerCase(),
    );
    if (planned) return startBlock({ ...planned, plannedMin }, e);
    const at = indexFor(blocks, slots, nowMin);
    const blockId = day.add(at, { ...idea, plannedMin, startedAt: time });
    lockIn({ date, blockId, title: idea.title, minutes: plannedMin, added: true }, e);
  };

  if (free || (!moment && !blocks.length))
    return (
      <Free
        date={date}
        blocks={blocks}
        skip={moment?.block.id}
        onStart={startFree}
        onBack={blocks.length ? () => setFree(false) : undefined}
        className={box}
      />
    );

  if (!moment)
    return (
      <section aria-label="Lock in" className={box}>
        <Heading over={locked ? 'Everything is answered' : 'Nothing left on the plan'}>
          {locked ? 'Today is locked' : 'One more can lift it'}
        </Heading>
        <LockBuddy
          mood={locked ? 'happy' : 'ready'}
          open={!locked}
          label={score == null ? undefined : `${score}%`}
          className="mx-auto mt-8 w-full max-w-64 lg:max-w-80"
        />
        <div className="mx-auto mt-6 flex max-w-xs flex-col items-stretch gap-3">
          <Button
            variant={locked ? 'secondary' : 'primary'}
            className="h-12! text-base!"
            onClick={() => setFree(true)}
          >
            One more lock-in
          </Button>
          <Button
            variant={locked ? 'primary' : 'secondary'}
            className={cn('h-12! text-base!', locked && 'order-first')}
            onClick={() => navigate(`/today?date=${addDays(date, 1)}`)}
          >
            Plan tomorrow
          </Button>
        </div>
      </section>
    );

  const title = moment.block.title || 'Untitled block';
  const min = moment.block.plannedMin || DEFAULT_LENGTH;
  return (
    <section aria-label="Lock in" className={box}>
      <Heading over={when(moment)}>{title}</Heading>
      <LockButton
        label="Lock in"
        name={`Lock in on ${title}, ${min} minutes`}
        onClick={(e) => startBlock(moment.block, e)}
      />
      <p className="mt-4 text-[17px] text-muted">
        <b className="font-extrabold text-ink">{hours(min)}</b>, then it marks itself done.
      </p>
      <button type="button" onClick={() => setFree(true)} className="textlink mt-2 h-10 px-2 text-base">
        Lock in on something else
      </button>
    </section>
  );
}

/** NextUp for places other than the Today page: it looks up the time and today's plan itself. */
export function NextUpToday({ className }: { className?: string }) {
  const { user } = useAuth();
  const now = nowIn(user?.timezone ?? 'UTC', useNow(15_000));
  const view = useDayScore(now.date, now.minutes);
  return <NextUp date={now.date} time={now.time} nowMin={now.minutes} view={view} className={className} />;
}

/** While the timer runs: the lock is shut and shows the time. Press it to go back in. */
function Session({ session, className }: { session: FocusSession; className?: string }) {
  const now = useTick(session);
  const open = useOpenTimer();
  if (endedUnattended(session, now))
    return (
      <section aria-label="Lock in" className={className}>
        <Heading over={`${session.minutes} min are over`}>Did you do {session.title}?</Heading>
        <LockBuddy mood="ready" open className="mx-auto mt-8 w-40" />
        <HowDidItGo session={session} className="mt-6" />
      </section>
    );
  return (
    <section aria-label="Lock in" className={className}>
      <Heading over={session.pausedAt ? 'Paused' : 'You are locked in on'}>{session.title}</Heading>
      <LockButton
        mood={session.pausedAt ? 'sleepy' : 'focus'}
        open={false}
        label={countdown(leftMs(session, now))}
        name="Open the timer"
        onClick={open}
      />
      <p className="mt-4 text-[17px] text-muted">
        {session.pausedAt ? 'Press the lock to carry on.' : 'Press the lock to open the timer.'}
      </p>
    </section>
  );
}

/** Lock in without a plan: say what, pick how long, press. It lands on today's plan by itself. */
function Free({
  date,
  blocks,
  skip,
  onStart,
  onBack,
  className,
}: {
  date: string;
  blocks: readonly BlockDto[];
  /** The block that was offered, which is not "something else". */
  skip?: string;
  onStart: (idea: Idea, minutes: number, e: Press) => void;
  onBack?: () => void;
  className?: string;
}) {
  const [title, setTitle] = useState('');
  const [min, setMin] = useState(DEFAULT_LENGTH);
  const ideas = useIdeas(date, blocks, skip);
  const { items: categories } = useCategories();
  const name = title.trim();
  const idea = ideas.find((i) => i.title.toLowerCase() === name.toLowerCase());
  return (
    <section aria-label="Lock in" className={className}>
      <Heading>
        <label htmlFor="lock-title">What are you locking in on?</label>
      </Heading>
      <input
        id="lock-title"
        value={title}
        maxLength={120}
        autoComplete="off"
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Maths, reading, gym…"
        className="field mx-auto mt-4 block h-13! w-full max-w-sm text-center text-lg! font-bold"
      />
      {ideas.length > 0 && (
        <Chips
          label="Ideas"
          options={ideas.map((i) => ({ value: i.title, label: i.title }))}
          value={idea?.title ?? null}
          onChange={setTitle}
          className="mx-auto mt-3 max-w-md justify-center"
        />
      )}
      <div className="mt-4 flex items-center justify-center gap-2">
        <Chips label="How long" options={LENGTHS} value={min} onChange={setMin} />
        <span aria-hidden="true" className="font-bold text-muted">
          min
        </span>
      </div>
      <LockButton
        label="Lock in"
        name={`Lock in on ${name || 'focus time'}, ${min} minutes`}
        onClick={(e) =>
          onStart(idea ?? { title: name || 'Focus time', categoryId: categoryFor(name, categories) }, min, e)
        }
        className="max-w-56! lg:max-w-64!"
      />
      {onBack && (
        <button type="button" onClick={onBack} className="textlink mt-3 h-10 px-2 text-base">
          Back to the plan
        </button>
      )}
    </section>
  );
}
