import type { TaskDto } from '@lockin/shared';
import { AddTask } from './AddTask';
import { TaskRow } from './TaskRow';
import { useTaskActions } from './useTasks';

/** The Today page's task panel: tasks scoring on this day, plus overdue and undated ones when it is today. */
export function TodayTasks({
  date,
  today,
  tasks,
  loading,
}: {
  date: string;
  today: string;
  tasks: TaskDto[];
  loading: boolean;
}) {
  const actions = useTaskActions();
  const open = tasks.filter((t) => !t.done && !t.missed).length;
  return (
    <section aria-label="Tasks for this day" className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Tasks</h2>
        <p className="text-xs text-muted">
          {tasks.length ? `${open} open of ${tasks.length}` : 'Tasks due this day count toward its score'}
        </p>
      </div>
      {loading ? (
        <div className="h-12 animate-pulse rounded-lg bg-line-2" />
      ) : (
        tasks.length > 0 && (
          <ul className="mb-3 space-y-2">
            {tasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                today={today}
                compact
                onPatch={(p) => actions.patch(t.id, p)}
                onRemove={() => actions.remove(t.id)}
              />
            ))}
          </ul>
        )
      )}
      <AddTask compact onAdd={(t) => actions.add({ ...t, due: date })} defaults={{ due: date }} />
    </section>
  );
}
