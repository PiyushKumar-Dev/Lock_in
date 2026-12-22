import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  addDays,
  mondayOf,
  type BodyDto,
  type RoutineDto,
  type WorkoutDayDto,
  type WorkoutEntryDto,
} from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { HttpError } from '../../api/client';
import { healthApi, hk } from '../../api/health';
import { newId } from '../../api/planning';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { DateNav, useDateParam } from '../../components/ui/DateNav';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { longDate, relDay, shortDate, todayFor } from '../../lib/dates';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { ReadoutCard } from '../today/Readout';

const field =
  'h-9 rounded-md border border-line bg-surface px-2 text-sm outline-none focus:border-board-3 dark:focus:border-gold';
const xBtn = 'grid size-8 place-items-center rounded-md text-muted hover:bg-bad/10 hover:text-bad';

function useFail() {
  const toast = useToast();
  return (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
}

export function WorkoutsPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useDateParam(params, setParams, today);
  const qc = useQueryClient();
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);

  const w = useSyncedDoc<WorkoutDayDto>({
    key: hk.workout(date),
    load: () => healthApi.workout(date),
    save: healthApi.putWorkout,
    empty: { date, entries: [] },
    label: 'your workout',
    onSaved: () => qc.invalidateQueries({ queryKey: ['workout', 'range'] }),
  });
  const week = useQuery({
    queryKey: hk.workoutRange(monday, sunday),
    queryFn: () => healthApi.workoutRange(monday, sunday),
  });
  const routines = useQuery({ queryKey: hk.routines, queryFn: healthApi.routines });
  const bodyFrom = addDays(today, -730);
  const body = useQuery({ queryKey: hk.body, queryFn: () => healthApi.body(bodyFrom, addDays(today, 1)) });
  const [pick, setPick] = useState('');
  const routine = routines.data?.find((r) => r.id === pick) ?? routines.data?.[0];

  const entries = w.doc.entries;
  const patch = (id: string, p: Partial<WorkoutEntryDto>) =>
    w.update((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) }));
  const add = (xs: Array<Partial<WorkoutEntryDto>>) =>
    w.update((d) => ({
      ...d,
      entries: [
        ...d.entries,
        ...xs.map((x) => ({ id: newId(), name: '', detail: '', minutes: null, done: false, ...x })),
      ],
    }));

  // This week's numbers: the open day from the live copy, the rest from the range query.
  const stats = (week.data ?? []).filter((x) => x.date !== date);
  const liveDone = entries.filter((e) => e.done);
  const inWeek = date >= monday && date <= sunday;
  const workoutDays = stats.filter((x) => x.done > 0).length + (inWeek && liveDone.length ? 1 : 0);
  const minutes =
    stats.reduce((a, x) => a + x.minutes, 0) +
    (inWeek ? liveDone.reduce((a, e) => a + (e.minutes ?? 0), 0) : 0);
  const rows = body.data ?? [];
  const lastWaist = [...rows].reverse().find((b) => b.waist != null);
  const lastWeight = [...rows].reverse().find((b) => b.weight != null);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{relDay(date, today) ?? 'Workouts'}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{longDate(date)}</h1>
        </div>
        <DateNav date={date} today={today} onChange={setDate} />
      </header>

      <section aria-label="Workout summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ReadoutCard label="Done this day" value={liveDone.length} sub={`of ${entries.length}`} />
        <ReadoutCard label="Workout days this week" value={workoutDays} sub="of 7" />
        <ReadoutCard label="Minutes this week" value={minutes} sub="min" />
        <ReadoutCard
          label="Waist"
          value={lastWaist ? `${lastWaist.waist} cm` : '–'}
          sub={lastWaist ? shortDate(lastWaist.date) : 'not measured'}
        />
        <ReadoutCard
          label="Weight"
          value={lastWeight ? `${lastWeight.weight} kg` : '–'}
          sub={lastWeight ? shortDate(lastWeight.date) : 'not measured'}
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-semibold">Workout {date === today ? 'today' : `on ${shortDate(date)}`}</h2>
        {!!routines.data?.length && (
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              aria-label="Routine"
              value={routine?.id ?? ''}
              onChange={(e) => setPick(e.target.value)}
              className={`${field} h-10`}
            >
              {routines.data.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button
              onClick={() => routine && add(routine.items.map((i) => ({ name: i.name, detail: i.detail })))}
            >
              Add this routine
            </Button>
          </div>
        )}
        {w.isLoading ? (
          <div className="h-20 animate-pulse rounded-lg bg-line-2" />
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted">Nothing logged yet. Add a routine or a single exercise.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="w-12 pb-2 font-medium">Done</th>
                  <th className="pb-2 font-medium">Exercise</th>
                  <th className="pb-2 font-medium">Sets and reps</th>
                  <th className="pb-2 text-right font-medium">Minutes</th>
                  <th className="sr-only">Delete</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className={cn('border-t border-line-2', e.done && 'text-muted')}>
                    <td className="py-1">
                      <input
                        type="checkbox"
                        checked={e.done}
                        onChange={(ev) => patch(e.id, { done: ev.target.checked })}
                        aria-label={`Mark ${e.name || 'exercise'} done`}
                        className="size-5 accent-board dark:accent-gold"
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <EditableText
                        label="Exercise"
                        value={e.name}
                        placeholder="Exercise"
                        onCommit={(name) => patch(e.id, { name })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <EditableText
                        label="Sets and reps"
                        value={e.detail}
                        placeholder="e.g. 3 × 12"
                        onCommit={(detail) => patch(e.id, { detail })}
                      />
                    </td>
                    <td className="w-24 py-1 pr-2">
                      <EditableNumber
                        label="Minutes"
                        value={e.minutes}
                        step={5}
                        onCommit={(minutes) => patch(e.id, { minutes })}
                      />
                    </td>
                    <td className="w-10 text-right">
                      <button
                        onClick={() =>
                          w.update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))
                        }
                        aria-label={`Delete ${e.name || 'exercise'}`}
                        className={xBtn}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Button variant="secondary" className="mt-3" onClick={() => add([{}])}>
          Add an exercise
        </Button>
      </section>

      <BodySection rows={rows} date={date} loading={body.isLoading} />
      <Routines routines={routines.data ?? []} />
    </div>
  );
}

function BodySection({ rows, date, loading }: { rows: BodyDto[]; date: string; loading: boolean }) {
  const qc = useQueryClient();
  const fail = useFail();
  const [series, setSeries] = useState<'waist' | 'weight'>('waist');
  const refresh = () => qc.invalidateQueries({ queryKey: hk.body });
  const put = useMutation({
    mutationFn: ({ d, b }: { d: string; b: { waist: number | null; weight: number | null } }) =>
      healthApi.putBody(d, b),
    onError: fail,
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: healthApi.deleteBody, onError: fail, onSettled: refresh });
  const pts = rows.filter((r) => r[series] != null).map((r) => ({ ...r, label: shortDate(r.date) }));
  const unit = series === 'waist' ? 'cm' : 'kg';
  const has = rows.some((r) => r.date === date);

  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Body measurements</h2>
        <div role="group" aria-label="Chart" className="inline-flex rounded-lg border border-line p-0.5">
          {(['waist', 'weight'] as const).map((k) => (
            <button
              key={k}
              aria-pressed={series === k}
              onClick={() => setSeries(k)}
              className={cn(
                'h-8 rounded-md px-3 text-sm font-medium capitalize text-muted',
                series === k ? 'bg-board text-white dark:bg-gold dark:text-board' : 'hover:bg-line-2',
              )}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="h-40 animate-pulse rounded-lg bg-line-2" />
      ) : pts.length < 2 ? (
        <p className="py-4 text-sm text-muted">
          Log your {series} once a week. A trend line appears after two measurements.
        </p>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pts} margin={{ top: 12, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} stroke="var(--line-2)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: 'var(--line)' }}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                domain={['dataMin - 1', 'dataMax + 1']}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                allowDecimals={false}
              />
              <Tooltip
                isAnimationActive={false}
                content={(p) => {
                  const r = p.active ? (p.payload?.[0]?.payload as BodyDto | undefined) : undefined;
                  return r ? (
                    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
                      <p className="font-semibold text-ink">{shortDate(r.date)}</p>
                      <p className="text-ink">
                        {r[series]} {unit}
                      </p>
                    </div>
                  ) : null;
                }}
              />
              <Line
                type="monotone"
                dataKey={series}
                stroke="var(--chart-bar)"
                strokeWidth={2}
                dot={{ r: 4, fill: 'var(--chart-bar)', stroke: 'var(--surface)', strokeWidth: 2 }}
                activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {rows.length > 0 && (
        <table className="mt-3 w-full max-w-md text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-1 font-medium">Date</th>
              <th className="pb-1 text-right font-medium">Waist (cm)</th>
              <th className="pb-1 text-right font-medium">Weight (kg)</th>
              <th className="sr-only">Delete</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((b) => (
              <tr key={b.date} className="border-t border-line-2">
                <td className="py-1">
                  {shortDate(b.date)} {b.date.slice(0, 4)}
                </td>
                <td className="w-28 py-1">
                  <EditableNumber
                    label="Waist in cm"
                    value={b.waist}
                    max={400}
                    decimals={1}
                    step={0.5}
                    onCommit={(waist) => put.mutate({ d: b.date, b: { waist, weight: b.weight } })}
                  />
                </td>
                <td className="w-28 py-1">
                  <EditableNumber
                    label="Weight in kg"
                    value={b.weight}
                    max={700}
                    decimals={1}
                    step={0.5}
                    onCommit={(weight) => put.mutate({ d: b.date, b: { waist: b.waist, weight } })}
                  />
                </td>
                <td className="w-10 text-right">
                  <button
                    onClick={() => remove.mutate(b.date)}
                    aria-label={`Delete measurement ${b.date}`}
                    className={xBtn}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!has && (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => put.mutate({ d: date, b: { waist: null, weight: null } })}
        >
          Add a measurement for {shortDate(date)}
        </Button>
      )}
    </section>
  );
}

function Routines({ routines }: { routines: RoutineDto[] }) {
  const qc = useQueryClient();
  const fail = useFail();
  const [name, setName] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: hk.routines });
  const add = useMutation({
    mutationFn: healthApi.addRoutine,
    onSuccess: () => setName(''),
    onError: fail,
    onSettled: refresh,
  });
  const patch = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Partial<RoutineDto> }) => healthApi.patchRoutine(id, p),
    onError: fail,
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: healthApi.deleteRoutine, onError: fail, onSettled: refresh });
  const setItems = (r: RoutineDto, items: RoutineDto['items']) => patch.mutate({ id: r.id, p: { items } });

  return (
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold">Routines ({routines.length})</summary>
      <p className="mt-2 text-sm text-muted">
        A routine is a list of exercises you can add to any day in one click.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {routines.map((r) => (
          <div key={r.id} className="rounded-lg border border-line p-3">
            <div className="flex items-center gap-2">
              <EditableText
                label="Routine name"
                value={r.name}
                onCommit={(n) => n.trim() && patch.mutate({ id: r.id, p: { name: n } })}
                className="font-semibold"
              />
              <button
                onClick={() => remove.mutate(r.id)}
                aria-label={`Delete routine ${r.name}`}
                className={xBtn}
              >
                ×
              </button>
            </div>
            <ul className="mt-1 space-y-0.5">
              {r.items.map((i) => (
                <li key={i.id} className="flex items-center gap-1">
                  <EditableText
                    label="Exercise"
                    value={i.name}
                    placeholder="Exercise"
                    onCommit={(v) =>
                      setItems(
                        r,
                        r.items.map((x) => (x.id === i.id ? { ...x, name: v } : x)),
                      )
                    }
                  />
                  <EditableText
                    label="Sets and reps"
                    value={i.detail}
                    placeholder="3 × 12"
                    onCommit={(v) =>
                      setItems(
                        r,
                        r.items.map((x) => (x.id === i.id ? { ...x, detail: v } : x)),
                      )
                    }
                    className="w-28"
                  />
                  <button
                    onClick={() =>
                      setItems(
                        r,
                        r.items.filter((x) => x.id !== i.id),
                      )
                    }
                    aria-label={`Remove ${i.name || 'exercise'}`}
                    className={xBtn}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              className="mt-1 h-8 px-2"
              onClick={() => setItems(r, [...r.items, { id: newId(), name: '', detail: '' }])}
            >
              + Add an exercise
            </Button>
          </div>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate({ name, items: [] });
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New routine, e.g. Push day"
          aria-label="New routine name"
          maxLength={60}
          className={`${field} h-10 flex-1`}
        />
        <Button type="submit" loading={add.isPending} disabled={!name.trim()}>
          New routine
        </Button>
      </form>
    </details>
  );
}
