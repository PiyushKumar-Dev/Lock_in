import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { TrendLine } from '../../components/ui/Charts';
import { Check } from '../../components/ui/Check';
import { Segments } from '../../components/ui/Choice';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { Facts } from '../../components/ui/Facts';
import { IconButton } from '../../components/ui/IconButton';
import { More } from '../../components/ui/More';
import { cn } from '../../lib/cn';
import { shortDate, todayFor } from '../../lib/dates';
import { useDateParam } from '../../lib/useDateParam';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { Amount } from './Amount';

function useFail() {
  const toast = useToast();
  return (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
}

export function WorkoutsPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const [date] = useDateParam(today);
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
    <div className="max-w-4xl space-y-5">
      <Facts
        label="Workout summary"
        items={[
          { label: 'Done this day', value: liveDone.length, sub: `of ${entries.length}` },
          { label: 'Days this week', value: workoutDays, sub: 'of 7' },
          { label: 'Time this week', value: `${minutes} min` },
          {
            label: 'Waist',
            value: lastWaist ? `${lastWaist.waist} cm` : '–',
            sub: lastWaist ? shortDate(lastWaist.date) : undefined,
          },
          {
            label: 'Weight',
            value: lastWeight ? `${lastWeight.weight} kg` : '–',
            sub: lastWeight ? shortDate(lastWeight.date) : undefined,
          },
        ]}
      />

      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="display text-xl">Workout</h2>
        {w.isLoading ? (
          <div className="h-20 animate-pulse rounded-2xl bg-line-2" />
        ) : entries.length === 0 ? (
          <p className="text-muted">Nothing here yet. Add a routine or one exercise.</p>
        ) : (
          <ul aria-label="Exercises" className="divide-y-2 divide-line-2">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-1 py-1.5 sm:flex-nowrap">
                <Check
                  checked={e.done}
                  onChange={(done) => patch(e.id, { done })}
                  label={`Mark ${e.name || 'exercise'} done`}
                  className="-ml-1.5"
                />
                <EditableText
                  label="Exercise"
                  value={e.name}
                  placeholder="Exercise"
                  onCommit={(name) => patch(e.id, { name })}
                  className={cn(
                    'w-auto! flex-1 basis-[calc(100%-6rem)] font-bold sm:basis-auto',
                    e.done && 'text-muted',
                  )}
                />
                <IconButton
                  icon="cross"
                  danger
                  label={`Delete ${e.name || 'exercise'}`}
                  onClick={() => w.update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))}
                  className="sm:order-last"
                />
                <EditableText
                  label="Sets and reps"
                  value={e.detail}
                  placeholder="3 × 12"
                  onCommit={(detail) => patch(e.id, { detail })}
                  className="ml-8 w-auto! flex-1 basis-20 sm:ml-0 sm:max-w-40"
                />
                <Amount unit="min">
                  <EditableNumber
                    label="Minutes"
                    value={e.minutes}
                    step={5}
                    onCommit={(minutes) => patch(e.id, { minutes })}
                  />
                </Amount>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {routines.data?.map((r) => (
            <Button
              key={r.id}
              variant="secondary"
              disabled={!r.items.length}
              aria-label={`Add the routine ${r.name}`}
              onClick={() => add(r.items.map((i) => ({ name: i.name, detail: i.detail })))}
            >
              {r.name}
            </Button>
          ))}
          <Button variant="secondary" onClick={() => add([{}])}>
            Add an exercise
          </Button>
        </div>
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
  const points = rows.flatMap((r) => {
    const value = r[series];
    return value == null ? [] : [{ date: r.date, label: shortDate(r.date), value }];
  });
  const unit = series === 'waist' ? 'cm' : 'kg';
  const has = rows.some((r) => r.date === date);

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="display text-xl">Body</h2>
        <Segments
          label="Chart"
          options={[
            { value: 'waist', label: 'Waist' },
            { value: 'weight', label: 'Weight' },
          ]}
          value={series}
          onChange={setSeries}
          className="bg-paper!"
        />
      </div>
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-line-2" />
      ) : points.length < 2 ? (
        <p className="text-muted">
          Measure your {series} once a week. The line shows up after two measurements.
        </p>
      ) : (
        <TrendLine label={series === 'waist' ? 'Waist' : 'Weight'} points={points} unit={unit} />
      )}
      {rows.length > 0 && (
        <ul aria-label="Measurements" className="max-h-80 divide-y-2 divide-line-2 overflow-y-auto">
          {[...rows].reverse().map((b) => (
            <li key={b.date} className="flex items-center gap-1 py-1.5">
              <span className="min-w-0 flex-1 truncate font-bold">{shortDate(b.date)}</span>
              <Amount unit="cm">
                <EditableNumber
                  label="Waist in cm"
                  value={b.waist}
                  max={400}
                  decimals={1}
                  step={0.5}
                  onCommit={(waist) => put.mutate({ d: b.date, b: { waist, weight: b.weight } })}
                />
              </Amount>
              <Amount unit="kg">
                <EditableNumber
                  label="Weight in kg"
                  value={b.weight}
                  max={700}
                  decimals={1}
                  step={0.5}
                  onCommit={(weight) => put.mutate({ d: b.date, b: { waist: b.waist, weight } })}
                />
              </Amount>
              <IconButton
                icon="cross"
                danger
                label={`Delete measurement ${b.date}`}
                onClick={() => remove.mutate(b.date)}
              />
            </li>
          ))}
        </ul>
      )}
      {!has && (
        <Button variant="secondary" onClick={() => put.mutate({ d: date, b: { waist: null, weight: null } })}>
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
    <More label={`Your routines${routines.length ? ` (${routines.length})` : ''}`}>
      <div className="card space-y-4 p-5 sm:p-6">
        <p className="text-[15px] text-muted">
          A routine is a list of exercises. Each one is a button above that adds all of them to the day.
        </p>
        {routines.map((r) => (
          <div key={r.id} className="border-t-2 border-line-2 pt-3">
            <div className="flex items-center gap-1">
              <EditableText
                label="Routine name"
                value={r.name}
                onCommit={(n) => n.trim() && patch.mutate({ id: r.id, p: { name: n } })}
                className="-ml-2 font-extrabold"
              />
              <IconButton
                icon="trash"
                danger
                label={`Delete routine ${r.name}`}
                onClick={() => remove.mutate(r.id)}
              />
            </div>
            <ul>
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
                    className="-ml-2"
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
                    className="w-28!"
                  />
                  <IconButton
                    icon="cross"
                    danger
                    label={`Remove ${i.name || 'exercise'}`}
                    onClick={() =>
                      setItems(
                        r,
                        r.items.filter((x) => x.id !== i.id),
                      )
                    }
                  />
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              className="-ml-4 text-muted"
              onClick={() => setItems(r, [...r.items, { id: newId(), name: '', detail: '' }])}
            >
              Add an exercise
            </Button>
          </div>
        ))}
        <form
          className="flex gap-2"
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
            className="field flex-1"
          />
          <Button type="submit" className="h-11!" loading={add.isPending} disabled={!name.trim()}>
            Add
          </Button>
        </form>
      </div>
    </More>
  );
}
