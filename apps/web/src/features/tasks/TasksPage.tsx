import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { TASK_SCOPES, type TaskScope } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { trackingApi, tk, type TaskListParams } from '../../api/tracking';
import { DayTabs } from '../../components/layout/PageTabs';
import { PageHeader } from '../../components/layout/PageHeader';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { todayFor } from '../../lib/dates';
import { AddTask } from './AddTask';
import { SCOPE_LABEL, TaskRow, taskState } from './TaskRow';
import { useTaskActions } from './useTasks';

const SCOPES = ['all', ...TASK_SCOPES] as const;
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
    <>
      <PageHeader
        title="Tasks"
        sub={
          overdue > 0 ? (
            <span className="text-bad">{overdue} overdue</span>
          ) : budget > 0 ? (
            `Open personal budget: ${budget.toLocaleString()}`
          ) : (
            'Each one counts on the day it is due'
          )
        }
      />
      <DayTabs />
      <div className="max-w-2xl space-y-4">
        <AddTask
          key={scope}
          onAdd={actions.add}
          scope={scope === 'all' ? 'day' : (scope as TaskScope)}
          due={scope === 'all' || scope === 'day' ? today : null}
          placeholder="What needs doing?"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Chips
            label="List"
            options={SCOPES.map((s) => ({ value: s, label: s === 'all' ? 'All' : SCOPE_LABEL[s] }))}
            value={scope}
            onChange={(v) => set('scope', v)}
          />
          <span className="flex gap-2 sm:ml-auto">
            <select
              aria-label="Status"
              value={status}
              onChange={(e) => set('status', e.target.value)}
              className="field h-10! rounded-xl! px-2! text-[15px]! font-bold"
            >
              <option value="open">To do</option>
              <option value="done">Done</option>
              <option value="all">Everything</option>
            </select>
            <select
              aria-label="Sort"
              value={sort}
              onChange={(e) => set('sort', e.target.value)}
              className="field h-10! rounded-xl! px-2! text-[15px]! font-bold"
            >
              <option value="priority">By priority</option>
              <option value="due">By date</option>
            </select>
          </span>
        </div>

        {list.isLoading ? (
          <div className="h-64 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />
        ) : list.isError ? (
          <p className="text-bad">Couldn't load tasks. Check your connection and try again.</p>
        ) : items.length === 0 ? (
          <div className="card p-8 text-center">
            <LockBuddy mood={status === 'done' ? 'ready' : 'happy'} open={false} className="mx-auto w-24" />
            <p className="mt-4 text-lg font-extrabold">
              {status === 'done' ? 'Nothing finished yet' : 'Nothing to do here'}
            </p>
            {status !== 'done' && <p className="text-muted">Type a task above to add one.</p>}
          </div>
        ) : (
          <ul className="card overflow-hidden" aria-label="Tasks">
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
    </>
  );
}
