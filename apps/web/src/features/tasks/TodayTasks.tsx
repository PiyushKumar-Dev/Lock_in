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
  const done = tasks.filter((t) => t.done).length;
  return (
    <section aria-label="Tasks for this day" className="card overflow-hidden">
      <div className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-1 sm:px-5 sm:pt-5">
        <h2 className="display text-xl">Tasks</h2>
        {tasks.length > 0 && (
          <span className="font-bold whitespace-nowrap">
            {done} of {tasks.length} done
          </span>
        )}
      </div>
      {loading ? (
        <div className="mx-4 my-2 h-12 animate-pulse rounded-xl bg-line-2" />
      ) : (
        tasks.length > 0 && (
          <ul>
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
      <div className="px-3 pt-2 pb-4 sm:px-4 sm:pb-5">
        <AddTask onAdd={actions.add} due={date} placeholder="Small things to do, like Call the bank" />
      </div>
    </section>
  );
}
