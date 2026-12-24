import { useState } from 'react';
import { addDays, TASK_SCOPES, type TaskDto, type TaskPatch } from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { Icon } from '../../components/ui/Icon';
import { Sheet } from '../../components/ui/Sheet';
import { Tick } from '../../components/ui/Tick';
import { cn } from '../../lib/cn';
import { shortDate } from '../../lib/dates';

export const PRIORITY_LABEL = { 1: 'High', 2: 'Normal', 3: 'Low' } as const;
const PRIORITY_COLOR = { 1: 'var(--bad)', 2: 'var(--accent-edge)', 3: 'var(--line)' } as const;
export const SCOPE_LABEL: Record<(typeof TASK_SCOPES)[number], string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  personal: 'Personal',
};

export function taskState(t: TaskDto, today: string) {
  if (t.done) return 'done' as const;
  if (t.missed) return 'missed' as const;
  if (t.due && t.due < today) return 'overdue' as const;
  if (t.due === today) return 'today' as const;
  return 'open' as const;
}

/** One task: tick it off, or press it to change it. */
export function TaskRow({
  task,
  today,
  compact,
  onPatch,
  onRemove,
}: {
  task: TaskDto;
  today: string;
  /** On a day's own list: leave out what that list already says. */
  compact?: boolean;
  onPatch: (p: TaskPatch) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const state = taskState(task, today);
  const details = [
    state === 'overdue'
      ? `Overdue since ${shortDate(task.due!)}`
      : state === 'missed'
        ? `Missed${task.missedOn ? ` on ${shortDate(task.missedOn)}` : ''}`
        : task.due === today
          ? !compact && 'Today'
          : task.due
            ? `Due ${shortDate(task.due)}`
            : 'No date',
    task.priority === 1 && 'High priority',
    !compact && task.scope !== 'day' && SCOPE_LABEL[task.scope],
    !compact && task.budget != null && `Budget ${task.budget.toLocaleString()}`,
  ].filter(Boolean);
  return (
    <li className="flex items-center pr-2 sm:pr-3">
      <button
        type="button"
        aria-label={`Open ${task.title}`}
        onClick={() => setOpen(true)}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left hover:bg-line-2/50 sm:pl-4"
      >
        <span
          aria-hidden="true"
          className="h-9 w-1.75 shrink-0 rounded-full"
          style={{ background: PRIORITY_COLOR[task.priority] }}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-[17px] leading-snug font-bold',
              (task.done || task.missed) && 'text-muted',
              task.missed && 'line-through',
            )}
          >
            {task.title}
          </span>
          {details.length > 0 && (
            <span
              className={cn(
                'block truncate text-sm',
                state === 'overdue' ? 'font-bold text-bad' : 'text-muted',
              )}
            >
              {details.join(', ')}
            </span>
          )}
        </span>
      </button>
      <Tick
        status={task.done ? 'done' : task.missed ? 'missed' : 'pending'}
        name={task.title}
        onChange={(s) => onPatch({ done: s === 'done' })}
      />
      {open && (
        <TaskSheet
          task={task}
          today={today}
          onPatch={onPatch}
          onRemove={onRemove}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}

const box = 'field h-11! rounded-xl!';

function TaskSheet({
  task,
  today,
  onPatch,
  onRemove,
  onClose,
}: {
  task: TaskDto;
  today: string;
  onPatch: (p: TaskPatch) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const closed = task.done || task.missed;
  const label = 'text-sm font-bold text-muted';
  return (
    <Sheet title={task.title} onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2">
          <p aria-hidden="true" className={label}>
            What
          </p>
          <EditableText
            label="Task title"
            value={task.title}
            onCommit={(title) => title.trim() && onPatch({ title })}
            className={box}
            maxLength={200}
          />
        </div>
        <div className="space-y-2">
          <p aria-hidden="true" className={label}>
            When
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Chips
              label="When"
              options={[
                { value: today, label: 'Today' },
                { value: addDays(today, 1), label: 'Tomorrow' },
                { value: '', label: 'No date' },
              ]}
              value={task.due ?? ''}
              onChange={(d) => onPatch({ due: d || null })}
            />
            <input
              type="date"
              aria-label="Due date"
              value={task.due ?? ''}
              onChange={(e) => onPatch({ due: e.target.value || null })}
              className={box}
            />
          </div>
          <p className="text-sm text-muted">It counts for the score of that day.</p>
        </div>
        <div className="space-y-2">
          <p aria-hidden="true" className={label}>
            Priority
          </p>
          <Chips
            label="Priority"
            options={([1, 2, 3] as const).map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
            value={task.priority}
            onChange={(priority) => onPatch({ priority })}
          />
        </div>
        <div className="space-y-2">
          <p aria-hidden="true" className={label}>
            List
          </p>
          <Chips
            label="List"
            options={TASK_SCOPES.map((s) => ({ value: s, label: SCOPE_LABEL[s] }))}
            value={task.scope}
            onChange={(scope) => onPatch({ scope })}
          />
          {task.scope === 'personal' && (
            <label className="flex items-center gap-2 pt-1">
              Budget
              <EditableNumber
                label="Budget"
                value={task.budget}
                onCommit={(budget) => onPatch({ budget })}
                max={1e9}
                className={cn(box, 'w-32!')}
              />
            </label>
          )}
        </div>
        <div className="flex items-center justify-between border-t-2 border-line-2 pt-3">
          <Button
            variant="ghost"
            className="-ml-3"
            title={closed ? undefined : 'Counts against today'}
            onClick={() => {
              onPatch(closed ? { done: false, missed: false } : { missed: true });
              onClose();
            }}
          >
            {closed ? 'Open it again' : 'I missed it'}
          </Button>
          <Button
            variant="ghost"
            className="-mr-3 text-bad!"
            aria-label={`Delete "${task.title}"`}
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            <Icon name="trash" className="size-4.5" />
            Delete
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
