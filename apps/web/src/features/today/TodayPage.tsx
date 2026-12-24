import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { daysBetween, nowIn, ymd, type CategoryDto, type MeDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { PageHeader } from '../../components/layout/PageHeader';
import { confetti } from '../../components/celebrate/confetti';
import { Icon, MiniLock } from '../../components/ui/Icon';
import { dayMonth, relDay, weekdayLong } from '../../lib/dates';
import { isHidden } from '../../lib/pages';
import { useNow } from '../../lib/useNow';
import { useWide } from '../../lib/useWide';
import { NextUp } from '../focus/NextUp';
import { useFocusSession } from '../focus/session';
import { useLockIn } from '../focus/useLockIn';
import { TodayTasks } from '../tasks/TodayTasks';
import { BlockSheet } from './BlockSheet';
import { CatchUp } from './CatchUp';
import { DailyNumbers } from './DailyNumbers';
import { DayNotes } from './DayNotes';
import { EmptyPlan } from './EmptyPlan';
import { momentOf } from './moment';
import { PlanCard } from './PlanCard';
import { Timeline } from './Timeline';
import { useDayScore } from './useDayScore';
import { WeekStrip } from './WeekStrip';

/** /today, and any other day with ?date=. Today leads with the lock; other days are just their plan. */
export function TodayPage() {
  const { user } = useAuth();
  const wide = useWide();
  const now = nowIn(user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, useNow(15_000));
  const today = now.date;
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && ymd.safeParse(raw).success ? raw : today;
  const isToday = date === today;
  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });

  const view = useDayScore(date, isToday ? now.minutes : null);
  const { day, blocks, slots, timings, score, line, locked } = view;
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const { data: categories = [] } = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const session = useFocusSession(user?.id);
  const lockIn = useLockIn();
  const [open, setOpen] = useState<string | null>(null);
  useLockedCelebration(date, locked, score);

  // The server counts today only once it has reached the line; the tick you just made counts at once here.
  const s = streak.data;
  const before = s ? s.current - (s.today.onLine ? 1 : 0) : 0;
  const days = before + (isToday ? (locked ? 1 : 0) : s?.today.onLine ? 1 : 0);

  const moment = momentOf(blocks, slots, isToday ? now.minutes : null);
  const chosen = blocks.findIndex((b) => b.id === open);
  const block = blocks[chosen];
  const strip = (
    <WeekStrip
      date={date}
      today={today}
      score={score}
      line={line}
      freeDay={s?.freeDayOn}
      onSelect={setDate}
      className={wide ? 'w-90 shrink-0' : 'mb-6'}
    />
  );

  const plan = day.isLoading ? (
    <div className="h-96 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />
  ) : blocks.length ? (
    <PlanCard
      date={date}
      today={today}
      view={view}
      categories={categories}
      current={moment && { id: moment.block.id, label: moment.kind === 'now' ? 'Now' : 'Next' }}
      running={session?.blockId}
      onOpen={setOpen}
    />
  ) : (
    <EmptyPlan key={date} date={date} today={today} day={day} categories={categories} />
  );
  const rest = (
    <>
      <TodayTasks date={date} today={today} tasks={view.tasks} loading={view.tasksLoading} />
      <DailyNumbers
        date={date}
        proteinTarget={user?.settings.proteinTarget ?? null}
        showHealth={!isHidden(user, 'health')}
      />
      <DayNotes key={date} notes={day.day.notes} onSave={day.setNotes} />
      {blocks.length > 0 && (
        <More label="See the day as a timeline">
          <DayTimeline
            view={view}
            categories={categories}
            nowMin={isToday ? now.minutes : null}
            onSelect={setOpen}
          />
        </More>
      )}
      <More label="How the score works">
        <ScoreHelp line={line} />
      </More>
    </>
  );

  return (
    <>
      <PageHeader
        title={<DateTitle date={date} short={!wide} onChange={setDate} />}
        sub={
          isToday ? (
            <TodayLine user={user} today={today} days={days} locked={locked} line={line} wide={wide} />
          ) : (
            <Link to="/today" className="textlink">
              {relDay(date, today) ? `${relDay(date, today)}. ` : ''}Back to today
            </Link>
          )
        }
      >
        {wide
          ? strip
          : days > 0 && (
              <span className="flex h-10.5 items-center gap-1.5 rounded-xl bg-surface px-3 font-extrabold">
                <MiniLock className="size-4.5" />
                {days}
                <span className="sr-only">{days === 1 ? 'day in a row' : 'days in a row'}</span>
              </span>
            )}
      </PageHeader>
      {!wide && strip}

      {isToday ? (
        <div className="items-start gap-10 lg:grid lg:grid-cols-[23.5rem_minmax(0,1fr)] xl:gap-12">
          <div className="space-y-6 lg:sticky lg:top-8">
            {!session && <CatchUp date={date} nowMin={now.minutes} today={view} />}
            {day.isLoading ? (
              <div className="mx-auto h-96 max-w-sm animate-pulse rounded-3xl bg-line-2" aria-busy="true" />
            ) : (
              <NextUp date={date} time={now.time} nowMin={now.minutes} view={view} />
            )}
          </div>
          <div className="mt-8 min-w-0 space-y-5 lg:mt-0">
            {plan}
            {rest}
          </div>
        </div>
      ) : (
        <div className="max-w-2xl space-y-5">
          {plan}
          {rest}
        </div>
      )}

      {block && (
        <BlockSheet
          key={block.id}
          block={block}
          timing={timings[chosen]!}
          categories={categories}
          onPatch={(p) => day.patch(block.id, p)}
          onRemove={() => day.remove(block.id)}
          onLockIn={
            isToday && !session && block.status === 'pending'
              ? (e) => {
                  day.patch(block.id, { startedAt: now.time });
                  const title = block.title || 'Untitled block';
                  lockIn(
                    { date, blockId: block.id, title, minutes: block.plannedMin || 25, added: false },
                    e,
                  );
                }
              : undefined
          }
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** The date, which opens a calendar when pressed. */
function DateTitle({
  date,
  short,
  onChange,
}: {
  date: string;
  short: boolean;
  onChange: (d: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className="relative inline-flex max-w-full">
      <button
        type="button"
        title="Choose another day"
        onClick={() => {
          const el = input.current;
          if (el?.showPicker) el.showPicker();
          else el?.focus();
        }}
        className="flex min-w-0 items-center gap-1"
      >
        <span className="truncate">
          {short ? weekdayLong(date) : `${weekdayLong(date)}, ${dayMonth(date)}`}
        </span>
        <Icon name="down" className="size-5 text-muted lg:size-6" strokeWidth={3} />
      </button>
      <input
        ref={input}
        type="date"
        value={date}
        aria-label="Go to a day"
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="pointer-events-none absolute inset-0 -z-10 text-base opacity-0"
        tabIndex={-1}
      />
    </span>
  );
}

function goalLine(goal: MeDto['mainGoal'], today: string): string | null {
  if (!goal || goal.done || !goal.targetDate) return null;
  const left = daysBetween(today, goal.targetDate);
  if (left < 0) return null;
  return left === 0 ? `${goal.title} is today` : `${left} ${left === 1 ? 'day' : 'days'} to ${goal.title}`;
}

/** Under the date: what the streak needs, and how far away the main goal is. */
function TodayLine({
  user,
  today,
  days,
  locked,
  line,
  wide,
}: {
  user: MeDto | null;
  today: string;
  days: number;
  locked: boolean;
  line: number;
  wide: boolean;
}) {
  const goal = goalLine(user?.mainGoal ?? null, today);
  const streak = locked
    ? days > 1
      ? `${days} days in a row.`
      : 'Day 1 is locked.'
    : days > 0
      ? `${days} ${days === 1 ? 'day' : 'days'} in a row. Reach ${line}% to make it ${days + 1}.`
      : `Reach ${line}% today to start a streak.`;
  return (
    <>
      {wide ? streak : dayMonth(today)}
      {goal && (
        <Link to="/settings/day" className="hover:underline">
          {wide ? ` ${goal}.` : `, ${goal}`}
        </Link>
      )}
    </>
  );
}

function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group px-1">
      <summary className="flex w-fit list-none items-center gap-1.5 rounded-lg py-1.5 font-bold text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon name="next" className="size-4.5 transition-transform group-open:rotate-90" strokeWidth={3} />
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function DayTimeline({
  view,
  categories,
  nowMin,
  onSelect,
}: {
  view: ReturnType<typeof useDayScore>;
  categories: readonly CategoryDto[];
  nowMin: number | null;
  onSelect: (id: string) => void;
}) {
  const map = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const saved = view.timings.reduce((a, t) => a + Math.max(0, t.saved ?? 0), 0);
  const lost = Math.round(view.timings.reduce((a, t) => a + t.lost, 0));
  return (
    <div className="card p-4">
      <Timeline
        blocks={view.blocks}
        timings={view.timings}
        categories={map}
        nowMin={nowMin}
        onSelect={onSelect}
      />
      {(saved > 0 || lost > 0) && (
        <p className="mt-2 text-[15px] text-muted">
          {[saved > 0 && `${saved} min saved`, lost > 0 && `${lost} min lost`].filter(Boolean).join(', ')} so
          far.
        </p>
      )}
    </div>
  );
}

function ScoreHelp({ line }: { line: number }) {
  return (
    <ul className="card list-disc space-y-1.5 p-5 pl-9 text-[15px] text-muted">
      <li>The score is how much of the plan you did, tasks for the day included.</li>
      <li>
        At {line}% the day is locked and counts for your streak.{' '}
        <Link to="/settings/day" className="textlink text-ink">
          Change the line
        </Link>
      </li>
      <li>Partly done gives credit for the minutes you did. Missed counts against the day.</li>
      <li>Starting late only costs you something on blocks with a clock time.</li>
      <li>One missed day a week does not break a streak.</li>
    </ul>
  );
}

/**
 * Confetti the moment a day reaches the line, and again at 100% (not when you open a day that was already
 * there). Skipped for people who ask for less motion, inside confetti().
 */
function useLockedCelebration(date: string, locked: boolean, score: number | null) {
  const last = useRef<{ date: string; locked: boolean; score: number | null } | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = { date, locked, score };
    if (!prev || prev.date !== date || prev.score === null) return;
    if ((locked && !prev.locked) || (score === 100 && prev.score < 100)) confetti();
  }, [date, locked, score]);
}
