import { TASK_SCOPES, type TaskDto, type TaskPatch } from '@lockin/shared';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { shortDate } from '../../lib/dates';

export const PRIORITY_LABEL = { 1: 'P1', 2: 'P2', 3: 'P3' } as const;
const PRIORITY_TONE = {
  1: 'bg-bad/10 text-bad border-bad/30',
  2: 'bg-flame/15 text-warn border-flame/40',
  3: 'bg-line-2 text-muted border-line',
} as const;
export const SCOPE_LABEL: Record<(typeof TASK_SCOPES)[number], string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  personal: 'Personal',
};

const select =
  'h-8 rounded-md border border-line bg-surface px-1.5 text-xs font-medium outline-none focus:border-brand-ink';

export function taskState(t: TaskDto, today: string) {
  if (t.done) return 'done' as const;
  if (t.missed) return 'missed' as const;
  if (t.due && t.due < today) return 'overdue' as const;
  if (t.due === today) return 'today' as const;
  return 'open' as const;
}

export function TaskRow({
  task,
  today,
  compact,
  onPatch,
  onRemove,
}: {
  task: TaskDto;
  today: string;
  compact?: boolean;
  onPatch: (p: TaskPatch) => void;
  onRemove: () => void;
}) {
  const state = taskState(task, today);
  const closed = state === 'done' || state === 'missed';
  return (
    <li
      className={cn(
        'group relative flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-line bg-surface px-2 py-1.5',
        closed && 'opacity-70',
      )}
    >
      <input
        type="checkbox"
        checked={task.done}
        onChange={(e) => onPatch({ done: e.target.checked })}
        aria-label={`Mark "${task.title}" done`}
        className="size-5 shrink-0 accent-brand"
      />
      <div className="min-w-40 flex-1 max-sm:pr-8">
        <EditableText
          label="Task title"
          value={task.title}
          onCommit={(title) => title.trim() && onPatch({ title })}
          className={cn(task.done && 'line-through', task.missed && 'text-bad line-through')}
          maxLength={200}
        />
      </div>
      <span className="flex flex-wrap items-center gap-1.5">
        {state === 'overdue' && (
          <span className="rounded-full bg-bad/10 px-2 py-0.5 text-xs font-semibold text-bad">
            Overdue · {shortDate(task.due!)}
          </span>
        )}
        {state === 'missed' && (
          <span className="rounded-full bg-bad/10 px-2 py-0.5 text-xs font-semibold text-bad">
            Missed{task.missedOn ? ` ${shortDate(task.missedOn)}` : ''}
          </span>
        )}
        <select
          aria-label="Priority"
          value={task.priority}
          onChange={(e) => onPatch({ priority: Number(e.target.value) as 1 | 2 | 3 })}
          className={cn(select, PRIORITY_TONE[task.priority])}
        >
          {([1, 2, 3] as const).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        {!compact && (
          <select
            aria-label="Scope"
            value={task.scope}
            onChange={(e) => onPatch({ scope: e.target.value as TaskDto['scope'] })}
            className={select}
          >
            {TASK_SCOPES.map((s) => (
              <option key={s} value={s}>
                {SCOPE_LABEL[s]}
              </option>
            ))}
          </select>
        )}
        <input
          type="date"
          aria-label="Due date"
          value={task.due ?? ''}
          onChange={(e) => onPatch({ due: e.target.value || null })}
          className={cn(select, 'w-30 sm:w-34')}
        />
        {task.scope === 'personal' && !compact && (
          <span className="flex items-center gap-1 text-xs text-muted">
            Budget
            <EditableNumber
              label="Budget"
              value={task.budget}
              onCommit={(budget) => onPatch({ budget })}
              max={1e9}
              className="h-8 w-24"
            />
          </span>
        )}
        {closed ? (
          <button
            onClick={() => onPatch({ done: false, missed: false })}
            className="h-8 rounded-md px-2 text-xs font-medium text-muted hover:bg-line-2"
          >
            Reopen
          </button>
        ) : (
          <button
            onClick={() => onPatch({ missed: true })}
            className="h-8 rounded-md px-2 text-xs font-medium text-muted hover:bg-bad/10 hover:text-bad"
            title="Counts against the day you mark it"
          >
            Missed
          </button>
        )}
        <button
          onClick={onRemove}
          aria-label={`Delete "${task.title}"`}
          className="grid size-8 place-items-center max-sm:absolute max-sm:top-2 max-sm:right-1 rounded-md text-muted hover:bg-bad/10 hover:text-bad"
        >
          ×
        </button>
      </span>
    </li>
  );
}
