import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { addDays, dayTotals, nowIn, schedule, taskScoreDate, ymd, type CategoryDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { DateNav } from '../../components/ui/DateNav';
import { longDate, relDay } from '../../lib/dates';
import { isHidden } from '../../lib/pages';
import { useNow } from '../../lib/useNow';
import { BlockList } from './BlockList';
import { DayHero } from './DayHero';
import { Timeline } from './Timeline';
import { useDay } from './useDay';
import { confetti } from '../../components/celebrate/confetti';
import { DayNotes } from './DayNotes';
import { DailyNumbers } from './DailyNumbers';
import { trackingApi, tk } from '../../api/tracking';
import { EmptyDayFormats, FormatPicker } from '../formats/FormatPicker';
import { TodayTasks } from '../tasks/TodayTasks';

export function TodayPage() {
  const { user } = useAuth();
  const tz = user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayStart = user?.settings.dayStart;
  const now = useNow();
  const clockNow = nowIn(tz, now);
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && ymd.safeParse(raw).success ? raw : clockNow.date;
  const isToday = date === clockNow.date;
  const setDate = (d: string) => setParams(d === clockNow.date ? {} : { date: d }, { replace: true });

  const day = useDay(date);
  const yesterday = useQuery({
    queryKey: qk.day(addDays(date, -1)),
    queryFn: () => planningApi.day(addDays(date, -1)),
  });
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const categories = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const catMap = useMemo(
    () => new Map<string, CategoryDto>((categories.data ?? []).map((c) => [c.id, c])),
    [categories.data],
  );

  const tasks = useQuery({
    queryKey: tk.tasks({ for: date }),
    queryFn: () => trackingApi.tasks({ for: date, status: 'all' }),
  });
  const taskItems = tasks.data?.items;
  // Plain derivations (cheap): the React Compiler lint can't preserve a memo keyed on `date` here.
  const scoringTasks = (taskItems ?? []).filter((t) => taskScoreDate(t) === date);

  const blocks = day.day.blocks;
  const timings = useMemo(() => schedule(blocks, dayStart), [blocks, dayStart]);
  // Instant client-side score with the same shared rules the server uses; the server's copy is what counts.
  const totals = dayTotals(blocks, scoringTasks, dayStart, timings);
  const score = blocks.length || tasks.data ? totals.score : day.day.score.score;
  useHundredCelebration(date, score);

  let nowMin: number | null = isToday ? clockNow.minutes : null;
  if (nowMin != null && timings.length && nowMin < Math.min(...timings.map((t) => t.start))) nowMin += 1440; // past midnight
  const currentIndex = nowMin == null ? -1 : timings.findIndex((t) => nowMin! >= t.start && nowMin! < t.end);

  const focusBlock = (id: string) =>
    document.querySelector<HTMLInputElement>(`#block-${id} input[aria-label="Block title"]`)?.focus();
  const addAndFocus = (index?: number) => {
    const id = day.add(index);
    setTimeout(() => focusBlock(id), 50);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{relDay(date, clockNow.date) ?? 'Plan'}</p>
          <h1 className="text-xl sm:text-3xl">{longDate(date)}</h1>
        </div>
        <DateNav date={date} today={clockNow.date} onChange={setDate} />
      </header>

      {day.isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-72 animate-pulse rounded-3xl bg-line-2" />
          <div className="h-64 animate-pulse rounded-xl bg-line-2" />
        </div>
      ) : blocks.length === 0 ? (
        <EmptyDay date={date} onAdd={() => addAndFocus()} replaceWith={day.replaceWith} />
      ) : (
        <>
          <DayHero
            blocks={blocks}
            timings={timings}
            score={score}
            yesterday={yesterday.data?.score.score ?? null}
            streak={streak.data}
            plannedMin={totals.plannedMin}
            nowMin={nowMin}
            currentIndex={currentIndex}
            isPast={date < clockNow.date}
            onDone={(id) => day.patch(id, { status: 'done' })}
            onStart={(id) => day.start(id, nowIn(tz).time)}
          />

          <section aria-label="Timeline of the day" className="rounded-xl border border-line bg-surface p-3">
            <Timeline
              blocks={blocks}
              timings={timings}
              categories={catMap}
              nowMin={nowMin}
              onSelect={focusBlock}
            />
          </section>

          <Toolbar date={date} onAdd={() => addAndFocus()} replaceWith={day.replaceWith} />

          <BlockList
            blocks={blocks}
            timings={timings}
            currentIndex={currentIndex}
            categories={categories.data ?? []}
            onReorder={day.reorder}
            actions={{
              patch: day.patch,
              start: (id) => day.start(id, nowIn(tz).time),
              insertBelow: (i) => addAndFocus(i + 1),
              remove: day.remove,
            }}
          />
          <details className="text-sm text-muted">
            <summary className="w-fit font-medium text-ink">How your score works</summary>
            <ul className="mt-2 max-w-2xl list-disc space-y-1 pl-5">
              <li>
                Tick a block when you finish it. Finishing under the planned minutes counts as time saved.
              </li>
              <li>
                Choose <b>Partly</b> if you did some of it: you get credit for the minutes you did.
              </li>
              <li>
                <b>Missed</b> counts against the day.
              </li>
              <li>
                Press <b>Start</b> when you begin. Late minutes count as lost, even if you finish.
              </li>
              <li>
                Actual minutes move every later block. A fixed start pins a block to a clock time. Both are
                under a block's arrow.
              </li>
            </ul>
          </details>
          {!categories.data?.length && (
            <p className="text-sm text-muted">
              <Link to="/settings/categories" className="font-medium text-brand-ink underline">
                Add categories
              </Link>{' '}
              to colour your blocks.
            </p>
          )}
        </>
      )}

      <TodayTasks date={date} today={clockNow.date} tasks={taskItems ?? []} loading={tasks.isLoading} />

      <DailyNumbers
        date={date}
        proteinTarget={user?.settings.proteinTarget ?? null}
        showHealth={!isHidden(user, 'health')}
      />

      <DayNotes key={date} notes={day.day.notes} onSave={day.setNotes} />
    </div>
  );
}

type ReplaceWith = ReturnType<typeof useDay>['replaceWith'];

function Toolbar({
  date,
  onAdd,
  replaceWith,
}: {
  date: string;
  onAdd: () => void;
  replaceWith: ReplaceWith;
}) {
  const [from, setFrom] = useState(addDays(date, -1));
  const [saving, setSaving] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();

  const saveTemplate = async () => {
    if (!saving?.trim()) return;
    try {
      await planningApi.templateFromDay(date, saving.trim());
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.show(`Saved "${saving.trim()}" as a day format`);
      setSaving(null);
    } catch (e) {
      toast.show(e instanceof HttpError ? e.message : 'Could not save the day format', { tone: 'error' });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onAdd}>Add block</Button>
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-controls="reuse-plan"
          onClick={() => setOpen((o) => !o)}
        >
          Reuse a plan
        </Button>
        {saving === null ? (
          <Button variant="ghost" onClick={() => setSaving('')}>
            Save as day format
          </Button>
        ) : (
          <form
            className="flex flex-wrap items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              void saveTemplate();
            }}
          >
            <input
              autoFocus
              value={saving}
              onChange={(e) => setSaving(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setSaving(null)}
              placeholder="Day format name"
              aria-label="Day format name"
              maxLength={60}
              className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
            />
            <Button type="submit" variant="secondary" disabled={!saving.trim()}>
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSaving(null)}>
              Cancel
            </Button>
          </form>
        )}
      </div>
      {open && (
        <div id="reuse-plan" className="grid gap-4 rounded-xl bg-line-2 p-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-semibold">From a day format</p>
            <FormatPicker date={date} onApplied={() => setOpen(false)} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">From another day</p>
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                aria-label="Day to copy from"
                className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
              />
              <Button
                variant="secondary"
                disabled={!from}
                onClick={() => {
                  replaceWith(() => planningApi.copyFrom(date, from, 'replace'), 'copy that day');
                  setOpen(false);
                }}
              >
                Replace with that day
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyDay({
  date,
  onAdd,
  replaceWith,
}: {
  date: string;
  onAdd: () => void;
  replaceWith: ReplaceWith;
}) {
  const yesterday = addDays(date, -1);
  return (
    <section className="rounded-xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="text-lg font-semibold">No plan for this day yet</h2>
      <p className="mt-1 text-sm text-muted">
        Every day can be different. Add blocks one at a time, copy yesterday, or use a day format you saved.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onAdd}>Add first block</Button>
        <Button
          variant="secondary"
          onClick={() => replaceWith(() => planningApi.copyFrom(date, yesterday), 'copy yesterday')}
        >
          Copy yesterday's plan
        </Button>
      </div>
      <h3 className="mt-6 mb-2 text-sm font-semibold">My day formats</h3>
      <EmptyDayFormats date={date} />
    </section>
  );
}

/**
 * Confetti the moment today's score reaches 100% (not when you open a day that's already at 100%, and
 * not again until it drops below and comes back). Skipped for reduced-motion users inside confetti().
 */
function useHundredCelebration(date: string, score: number | null) {
  const last = useRef<{ date: string; score: number | null } | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = { date, score };
    if (prev && prev.date === date && prev.score !== null && prev.score < 100 && score === 100) confetti();
  }, [date, score]);
}
