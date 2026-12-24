import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addMonths,
  MONTH_GOAL_STATUSES,
  monthDates,
  monthGoalInput,
  weekdayIndex,
  ym,
  type MonthGoalDto,
  type MonthGoalInput,
} from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { HttpError } from '../../api/client';
import { planningApi, qk } from '../../api/planning';
import { trackingApi, tk } from '../../api/tracking';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { monthLabel, todayFor } from '../../lib/dates';
import { heatStyle } from '../../lib/score';
import { ReadoutCard } from '../today/Readout';

const STATUS_LABEL: Record<MonthGoalDto['status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  done: 'Done',
  dropped: 'Dropped',
};
const cell = 'h-9 rounded-md border border-line bg-surface px-2 text-sm outline-none focus:border-brand-ink';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function useGoals(month: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = tk.monthGoals(month);
  const query = useQuery({ queryKey: key, queryFn: () => trackingApi.monthGoals(month) });
  const fail = (label: string) => (err: unknown) =>
    toast.show(err instanceof HttpError ? err.message : `Couldn't ${label}. Check your connection.`, {
      tone: 'error',
    });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const patch = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Partial<MonthGoalInput> }) => trackingApi.patchMonthGoal(id, p),
    onMutate: async ({ id, p }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<MonthGoalDto[]>(key);
      qc.setQueryData<MonthGoalDto[]>(key, (gs) =>
        gs?.map((g) => (g.id === id ? ({ ...g, ...p } as MonthGoalDto) : g)),
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(key, ctx?.prev);
      fail('update the goal')(e);
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => trackingApi.deleteMonthGoal(id),
    onMutate: async (id) => {
      const prev = qc.getQueryData<MonthGoalDto[]>(key);
      qc.setQueryData<MonthGoalDto[]>(key, (gs) => gs?.filter((g) => g.id !== id));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(key, ctx?.prev);
      fail('delete the goal')(e);
    },
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: trackingApi.addMonthGoal,
    onError: fail('add the goal'),
    onSettled: refresh,
  });
  const carry = useMutation({
    mutationFn: () => trackingApi.carryGoals(addMonths(month, -1), month),
    onSuccess: (r) =>
      toast.show(
        r.items.length
          ? `Carried ${r.items.length} unfinished goal${r.items.length > 1 ? 's' : ''}`
          : 'Nothing left to carry over',
      ),
    onError: fail('carry goals over'),
    onSettled: refresh,
  });
  return { query, patch, remove, add, carry };
}

export function MonthPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const thisMonth = today.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const raw = params.get('month');
  const month = raw && ym.safeParse(raw).success ? raw : thisMonth;
  const go = (m: string) => setParams(m === thisMonth ? {} : { month: m }, { replace: true });

  const dates = useMemo(() => monthDates(month), [month]);
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;
  const range = useQuery({ queryKey: tk.range(from, to), queryFn: () => trackingApi.range(from, to) });
  const categories = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const goals = useGoals(month);
  const items = goals.query.data ?? [];
  const byDate = new Map((range.data?.days ?? []).map((d) => [d.date, d]));
  const doneGoals = items.filter((g) => g.status === 'done').length;
  const avgProgress = items.length ? Math.round(items.reduce((a, g) => a + g.progress, 0) / items.length) : 0;
  const plannedDays = (range.data?.days ?? []).filter((d) => d.total > 0).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{month === thisMonth ? 'This month' : 'Month'}</p>
          <h1 className="text-2xl sm:text-3xl">{monthLabel(month)}</h1>
        </div>
        <nav className="flex items-center gap-2" aria-label="Choose month">
          <Button variant="secondary" onClick={() => go(addMonths(month, -1))} aria-label="Previous month">
            ←
          </Button>
          <Button variant="secondary" onClick={() => go(thisMonth)} disabled={month === thisMonth}>
            This month
          </Button>
          <Button variant="secondary" onClick={() => go(addMonths(month, 1))} aria-label="Next month">
            →
          </Button>
        </nav>
      </header>

      <section aria-label="Month summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ReadoutCard
          label="Month score"
          value={range.data ? `${range.data.period.score}%` : '–'}
          sub={`${plannedDays} days planned`}
        />
        <ReadoutCard label="Goals done" value={`${doneGoals}`} sub={`of ${items.length}`} />
        <ReadoutCard label="Average progress" value={`${avgProgress}%`} sub="across goals" />
        <ReadoutCard
          label="Items done"
          value={range.data ? `${range.data.period.done}` : '–'}
          sub={`of ${range.data?.period.total ?? 0} planned`}
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Goals</h2>
          <Button variant="secondary" loading={goals.carry.isPending} onClick={() => goals.carry.mutate()}>
            Carry over unfinished from {monthLabel(addMonths(month, -1)).split(' ')[0]}
          </Button>
        </div>
        {goals.query.isLoading ? (
          <div className="h-24 animate-pulse rounded-lg bg-line-2" />
        ) : (
          <div className="relative md:overflow-x-auto">
            {/* A table on wide screens; on phones each goal becomes a small two-column card. */}
            <table className="w-full text-sm max-md:block md:min-w-[760px]">
              <thead className="max-md:sr-only">
                <tr className="text-left text-xs text-muted">
                  <th className="pb-2 font-medium">Goal</th>
                  <th className="pb-2 font-medium">Category</th>
                  <th className="pb-2 font-medium">Target</th>
                  <th className="pb-2 font-medium">Deadline</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Progress</th>
                  <th className="sr-only">Actions</th>
                </tr>
              </thead>
              <tbody className="max-md:block">
                {items.map((g) => {
                  const p = (patch: Partial<MonthGoalInput>) => goals.patch.mutate({ id: g.id, p: patch });
                  return (
                    <tr
                      key={g.id}
                      className="border-t border-line-2 align-middle max-md:relative max-md:grid max-md:grid-cols-2 max-md:items-center max-md:py-2"
                    >
                      <td className="py-1 pr-2 max-md:col-span-2 max-md:pr-10">
                        <EditableText
                          label="Goal title"
                          value={g.title}
                          onCommit={(title) => title.trim() && p({ title })}
                          className={cn(g.status === 'dropped' && 'text-muted line-through')}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <select
                          aria-label="Category"
                          value={g.categoryId ?? ''}
                          onChange={(e) => p({ categoryId: e.target.value || null })}
                          className={cell}
                        >
                          <option value="">—</option>
                          {(categories.data ?? []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 pr-2">
                        <EditableText
                          label="Target"
                          placeholder="Target"
                          value={g.target}
                          onCommit={(target) => p({ target })}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <input
                          type="date"
                          aria-label="Deadline"
                          value={g.deadline ?? ''}
                          onChange={(e) => p({ deadline: e.target.value || null })}
                          className={cell}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <select
                          aria-label="Status"
                          value={g.status}
                          onChange={(e) => {
                            const status = e.target.value as MonthGoalDto['status'];
                            p(status === 'done' ? { status, progress: 100 } : { status });
                          }}
                          className={cell}
                        >
                          {MONTH_GOAL_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABEL[s]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 pr-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${g.progress}%` }}
                            />
                          </div>
                          <EditableNumber
                            label="Progress percent"
                            value={g.progress}
                            max={100}
                            onCommit={(v) => p({ progress: Math.min(100, Math.max(0, Math.round(v ?? 0))) })}
                            className="w-16"
                          />
                        </div>
                      </td>
                      <td className="py-1 text-right max-md:absolute max-md:top-2 max-md:right-0">
                        <button
                          onClick={() => goals.remove.mutate(g.id)}
                          aria-label={`Delete "${g.title}"`}
                          className="grid size-8 place-items-center rounded-md text-muted hover:bg-bad/10 hover:text-bad"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {items.length === 0 && (
              <p className="py-3 text-sm text-muted">
                No goals for this month yet. Add the few that matter most.
              </p>
            )}
          </div>
        )}
        <AddGoal month={month} onAdd={(g) => goals.add.mutateAsync(g)} />
      </section>

      <section aria-label="Calendar" className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-semibold">Calendar</h2>
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
          {Array.from({ length: weekdayIndex(from) }, (_, i) => (
            <div key={`pad${i}`} />
          ))}
          {dates.map((d) => {
            const s = d > today ? undefined : byDate.get(d);
            return (
              <Link
                key={d}
                to={d === today ? '/today' : `/today?date=${d}`}
                title={s?.score != null ? `${d}: ${s.score}% (${s.done}/${s.total})` : `${d}: no plan`}
                className={cn(
                  'flex h-12 flex-col items-center justify-center rounded-lg border border-transparent text-ink transition hover:border-brand-ink sm:h-16',
                  d === today && 'ring-2 ring-brand-ink',
                )}
                style={heatStyle(s?.score)}
              >
                <span className="text-sm font-semibold">{Number(d.slice(8))}</span>
                <span className="hidden text-[11px] tabular-nums sm:block">
                  {s?.score != null ? `${s.score}%` : ''}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function AddGoal({ month, onAdd }: { month: string; onAdd: (g: MonthGoalInput) => Promise<unknown> }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = monthGoalInput.safeParse({ month, title });
        if (!parsed.success) return;
        setBusy(true);
        try {
          await onAdd(parsed.data);
          setTitle('');
        } catch {
          /* toast shown */
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add a goal for this month…"
        aria-label="New month goal"
        maxLength={200}
        className={`${cell} h-10 flex-1`}
      />
      <Button type="submit" loading={busy} disabled={!title.trim()}>
        Add goal
      </Button>
    </form>
  );
}
