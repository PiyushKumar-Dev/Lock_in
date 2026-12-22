import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { TASK_SCOPES } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { trackingApi, tk, type TaskListParams } from '../../api/tracking';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { todayFor } from '../../lib/dates';
import { AddTask } from './AddTask';
import { SCOPE_LABEL, TaskRow, taskState } from './TaskRow';
import { useTaskActions } from './useTasks';

const SCOPES = ['all', ...TASK_SCOPES] as const;
const STATUSES = [
  ['open', 'Open'],
  ['done', 'Done'],
  ['all', 'All'],
] as const;

function Tabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-line bg-surface p-0.5"
    >
      {options.map(([v, text]) => (
        <button
          key={v}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn(
            'h-8 rounded-md px-3 text-sm font-medium text-muted transition-colors',
            value === v ? 'bg-board text-white dark:bg-gold dark:text-board' : 'hover:bg-line-2',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function TasksPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const [params, setParams] = useSearchParams();
  const scope = (SCOPES as readonly string[]).includes(params.get('scope') ?? '')
    ? params.get('scope')!
    : 'all';
  const status = (params.get('status') as TaskListParams['status']) || 'open';
  const sort = params.get('sort') === 'due' ? 'due' : 'priority';
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };

  const filter: TaskListParams = { scope, status, sort };
  const list = useInfiniteQuery({
    queryKey: tk.tasks(filter),
    queryFn: ({ pageParam }) => trackingApi.tasks({ ...filter, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const actions = useTaskActions();
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const overdue = items.filter((t) => taskState(t, today) === 'overdue').length;
  const budget = items
    .filter((t) => t.scope === 'personal' && !t.done && t.budget)
    .reduce((a, t) => a + (t.budget ?? 0), 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
          <p className="mt-1 text-sm text-muted">
            A task counts toward the score of the day it's due. Marking it missed counts against the day you
            mark it.
          </p>
        </div>
        {(overdue > 0 || budget > 0) && (
          <p className="text-sm">
            {overdue > 0 && <span className="font-semibold text-bad">{overdue} overdue</span>}
            {overdue > 0 && budget > 0 && ' · '}
            {budget > 0 && (
              <span className="text-muted">Open personal budget: {budget.toLocaleString()}</span>
            )}
          </p>
        )}
      </header>

      <section className="rounded-xl border border-line bg-surface p-4">
        <AddTask
          key={scope}
          onAdd={actions.add}
          defaults={{ scope: scope === 'all' ? 'day' : (scope as (typeof TASK_SCOPES)[number]), due: today }}
        />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          label="Scope"
          value={scope}
          options={SCOPES.map((s) => [s, s === 'all' ? 'All' : SCOPE_LABEL[s]] as const)}
          onChange={(v) => set('scope', v)}
        />
        <Tabs label="Status" value={status} options={STATUSES} onChange={(v) => set('status', v)} />
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          Sort
          <select
            value={sort}
            onChange={(e) => set('sort', e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
          >
            <option value="priority">Priority</option>
            <option value="due">Due date</option>
          </select>
        </label>
      </div>

      {list.isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-line-2" />
          ))}
        </div>
      ) : list.isError ? (
        <p className="text-sm text-bad">Couldn't load tasks. Check your connection and try again.</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center">
          <p className="font-medium">{status === 'done' ? 'Nothing finished yet' : 'No tasks here'}</p>
          <p className="mt-1 text-sm text-muted">
            {status === 'open' ? 'Add one above. Give it a due date so it counts toward that day.' : ''}
          </p>
        </div>
      ) : (
        <ul className="space-y-2" aria-label="Tasks">
          {items.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              today={today}
              onPatch={(p) => actions.patch(t.id, p)}
              onRemove={() => actions.remove(t.id)}
            />
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          Load more
        </Button>
      )}
    </div>
  );
}
