import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { addDays, mondayOf, ymd, type CheckItemDto, type WeekDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { trackingApi, tk } from '../../api/tracking';
import { Button } from '../../components/ui/Button';
import { Checklist } from '../../components/ui/Checklist';
import { cn } from '../../lib/cn';
import { shortDate, todayFor, weekdayShort } from '../../lib/dates';
import { scoreTone } from '../../lib/score';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { ReadoutCard } from '../today/Readout';
import { isHidden } from '../../lib/pages';
import { healthApi, hk } from '../../api/health';
import { WeekNumbers } from './WeekNumbers';

const emptyWeek = (monday: string): WeekDto => ({
  monday,
  goals: [],
  days: Array.from({ length: 7 }, () => []),
});

function useWeek(monday: string) {
  const w = useSyncedDoc<WeekDto>({
    key: tk.week(monday),
    load: () => trackingApi.week(monday),
    save: (doc) => trackingApi.putWeek(monday, { goals: doc.goals, days: doc.days }),
    empty: emptyWeek(monday),
    label: 'the week',
  });
  return { week: w.doc, isLoading: w.isLoading, update: w.update };
}

const countDone = (items: CheckItemDto[]) => items.filter((i) => i.done).length;

export function WeekPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const streakAt = user?.settings.streakAt ?? 60;
  const [params, setParams] = useSearchParams();
  const raw = params.get('week');
  const monday = mondayOf(raw && ymd.safeParse(raw).success ? raw : today);
  const thisMonday = mondayOf(today);
  const go = (m: string) => setParams(m === thisMonday ? {} : { week: m }, { replace: true });
  const sunday = addDays(monday, 6);

  const { week, isLoading, update } = useWeek(monday);
  const range = useQuery({
    queryKey: tk.range(monday, sunday),
    queryFn: () => trackingApi.range(monday, sunday),
  });
  const byDate = new Map((range.data?.days ?? []).map((d) => [d.date, d]));
  const showHealth = !isHidden(user, 'health');
  const diet = useQuery({
    enabled: showHealth,
    queryKey: hk.dietRange(monday, sunday),
    queryFn: () => healthApi.dietRange(monday, sunday),
  });
  const workouts = useQuery({
    enabled: showHealth,
    queryKey: hk.workoutRange(monday, sunday),
    queryFn: () => healthApi.workoutRange(monday, sunday),
  });
  const protein = new Map((diet.data ?? []).map((d) => [d.date, d.protein]));
  const worked = new Set((workouts.data ?? []).filter((w) => w.done > 0).map((w) => w.date));
  const proteinTarget = user?.settings.proteinTarget ?? null;
  const proteinDays = proteinTarget ? [...protein.values()].filter((p) => p >= proteinTarget).length : null;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const items = week.days.flat();
  const plannedDays = (range.data?.days ?? []).filter((d) => d.total > 0).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{monday === thisMonday ? 'This week' : 'Week'}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {shortDate(monday)} – {shortDate(sunday)} {sunday.slice(0, 4)}
          </h1>
        </div>
        <nav className="flex items-center gap-2" aria-label="Choose week">
          <Button variant="secondary" onClick={() => go(addDays(monday, -7))} aria-label="Previous week">
            ←
          </Button>
          <Button variant="secondary" onClick={() => go(thisMonday)} disabled={monday === thisMonday}>
            This week
          </Button>
          <Button variant="secondary" onClick={() => go(addDays(monday, 7))} aria-label="Next week">
            →
          </Button>
        </nav>
      </header>

      <section aria-label="Week summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <ReadoutCard
          label="Week score"
          value={range.data ? `${range.data.period.score}%` : '–'}
          sub={`${plannedDays} of 7 days planned`}
          tone={range.data && range.data.period.score >= streakAt ? 'good' : undefined}
        />
        <ReadoutCard
          label="Planned items done"
          value={range.data ? `${range.data.period.done}` : '–'}
          sub={`of ${range.data?.period.total ?? 0}${range.data?.period.missed ? `, ${range.data.period.missed} missed` : ''}`}
        />
        <ReadoutCard
          label="Week goals"
          value={`${countDone(week.goals)}`}
          sub={`of ${week.goals.length} done`}
        />
        <ReadoutCard label="Day checklists" value={`${countDone(items)}`} sub={`of ${items.length} done`} />
        {showHealth && (
          <>
            <ReadoutCard label="Workout days" value={worked.size} sub="of 7" />
            <ReadoutCard
              label="Protein on target"
              value={proteinDays ?? '–'}
              sub={proteinDays == null ? 'set a target in Settings' : 'of 7 days'}
            />
          </>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">Goals for the week</h2>
        {isLoading ? (
          <div className="h-16 animate-pulse rounded-lg bg-line-2" />
        ) : (
          <Checklist
            label="Week goals"
            placeholder="Add a goal for this week…"
            items={week.goals}
            onChange={(goals) => update((w) => ({ ...w, goals }))}
          />
        )}
      </section>

      <section
        aria-label="Days"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7"
      >
        {dates.map((d, i) => {
          // Future days have no score yet (an open task due later would otherwise show 0%).
          const s = d > today ? undefined : byDate.get(d);
          const due = byDate.get(d)?.tasksDue ?? 0;
          return (
            <article
              key={d}
              className={cn(
                'flex min-w-0 flex-col rounded-xl border border-line bg-surface p-3',
                d === today &&
                  'border-board-3/50 ring-1 ring-board-3/30 dark:border-gold/50 dark:ring-gold/30',
              )}
            >
              <header className="mb-2 flex items-baseline justify-between gap-2">
                <Link
                  to={d === today ? '/today' : `/today?date=${d}`}
                  className="font-semibold hover:underline"
                  title="Open this day's plan"
                >
                  {weekdayShort(d)} <span className="font-normal text-muted">{shortDate(d)}</span>
                </Link>
                <span className={cn('text-sm font-semibold tabular-nums', scoreTone(s?.score, streakAt))}>
                  {s?.score != null ? `${s.score}%` : '–'}
                </span>
              </header>
              <p className="mb-2 text-xs text-muted">
                {d > today ? 'Upcoming' : s && s.total > 0 ? `${s.done}/${s.total} done` : 'No plan'}
                {due ? ` · ${due} task${due > 1 ? 's' : ''} due` : ''}
                {protein.get(d) ? ` · ${Math.round(protein.get(d)!)} g protein` : ''}
                {worked.has(d) ? ' · workout ✓' : ''}
              </p>
              <Checklist
                label={`${weekdayShort(d)} checklist`}
                placeholder="Add…"
                items={week.days[i] ?? []}
                onChange={(next) =>
                  update((w) => ({ ...w, days: w.days.map((x, j) => (j === i ? next : x)) }))
                }
              />
            </article>
          );
        })}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-semibold">Daily numbers</h2>
        <WeekNumbers dates={dates} />
      </section>
    </div>
  );
}
