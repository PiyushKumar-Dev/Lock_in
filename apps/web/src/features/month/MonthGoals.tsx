import { useState } from 'react';
import {
  addMonths,
  MONTH_GOAL_STATUSES,
  monthGoalInput,
  type CategoryDto,
  type MonthGoalDto,
  type MonthGoalInput,
} from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { EditableText } from '../../components/ui/Editable';
import { Icon } from '../../components/ui/Icon';
import { BOX, Part } from '../../components/ui/Part';
import { Sheet } from '../../components/ui/Sheet';
import { Tick } from '../../components/ui/Tick';
import { cn } from '../../lib/cn';
import { monthLabel, shortDate } from '../../lib/dates';
import { useMonthGoals } from './useMonthGoals';

const STATUS_LABEL: Record<MonthGoalDto['status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  done: 'Done',
  dropped: 'Dropped',
};

type Patch = (p: Partial<MonthGoalInput>) => void;
const statusPatch = (status: MonthGoalDto['status']): Partial<MonthGoalInput> =>
  status === 'done' ? { status, progress: 100 } : { status };

/** The goals of a month: tick one off, or press it to change it and move its progress. */
export function MonthGoals({ month, categories }: { month: string; categories: readonly CategoryDto[] }) {
  const goals = useMonthGoals(month);
  const { items } = goals;
  const done = items.filter((g) => g.status === 'done').length;
  const average = items.length ? Math.round(items.reduce((a, g) => a + g.progress, 0) / items.length) : 0;
  const before = monthLabel(addMonths(month, -1)).split(' ')[0];
  return (
    <section className="card overflow-hidden" aria-labelledby="month-goals">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 pt-5">
        <h2 id="month-goals" className="display text-xl">
          Goals
        </h2>
        {items.length > 0 && (
          <p className="text-sm font-semibold text-muted">
            {done} of {items.length} done, {average}% on average
          </p>
        )}
      </header>
      {goals.isLoading ? (
        <div className="m-5 h-24 animate-pulse rounded-xl bg-line-2" />
      ) : items.length === 0 ? (
        <p className="px-5 pt-1 text-muted">No goals yet. Add the few that matter most this month.</p>
      ) : (
        <ul aria-label="Goals" className="mt-2">
          {items.map((g) => (
            <GoalRow
              key={g.id}
              goal={g}
              categories={categories}
              onPatch={(p) => goals.patch.mutate({ id: g.id, p })}
              onRemove={() => goals.remove.mutate(g.id)}
            />
          ))}
        </ul>
      )}
      <AddGoal month={month} onAdd={(g) => goals.add.mutateAsync(g)} />
      <Button
        variant="ghost"
        className="mx-2 mb-3 text-muted"
        loading={goals.carry.isPending}
        onClick={() => goals.carry.mutate()}
      >
        Bring unfinished goals from {before}
      </Button>
    </section>
  );
}

function GoalRow({
  goal,
  categories,
  onPatch,
  onRemove,
}: {
  goal: MonthGoalDto;
  categories: readonly CategoryDto[];
  onPatch: Patch;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const closed = goal.status === 'done' || goal.status === 'dropped';
  const details = [
    goal.target,
    categories.find((c) => c.id === goal.categoryId)?.name,
    goal.deadline && `by ${shortDate(goal.deadline)}`,
    goal.status === 'dropped' && 'dropped',
  ].filter(Boolean);
  return (
    <li className="flex items-center pr-3">
      <button
        type="button"
        aria-label={`Open ${goal.title}`}
        onClick={() => setOpen(true)}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-4 py-2.5 pl-5 text-left hover:bg-line-2/50"
      >
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-[17px] leading-snug font-bold',
              closed && 'text-muted',
              goal.status === 'dropped' && 'line-through',
            )}
          >
            {goal.title}
          </span>
          {details.length > 0 && (
            <span className="block truncate text-sm text-muted">{details.join(', ')}</span>
          )}
        </span>
        {!closed && (
          <span className="flex w-24 shrink-0 items-center gap-2 sm:w-44">
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-accent shadow-[inset_0_-3px_0_var(--accent-edge)]"
                style={{ width: `${goal.progress}%` }}
              />
            </span>
            <span className="w-9 text-right text-sm font-bold">{goal.progress}%</span>
          </span>
        )}
      </button>
      <Tick
        status={goal.status === 'done' ? 'done' : goal.status === 'dropped' ? 'missed' : 'pending'}
        name={goal.title}
        onChange={(s) => onPatch(statusPatch(s === 'done' ? 'done' : 'in_progress'))}
      />
      {open && (
        <GoalSheet
          goal={goal}
          categories={categories}
          onPatch={onPatch}
          onRemove={onRemove}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}

function GoalSheet({
  goal,
  categories,
  onPatch,
  onRemove,
  onClose,
}: {
  goal: MonthGoalDto;
  categories: readonly CategoryDto[];
  onPatch: Patch;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const shown = progress ?? goal.progress;
  const saveProgress = () => {
    if (progress == null) return;
    setProgress(null);
    if (progress === goal.progress) return;
    // Moving the bar also says where the goal stands, so the status never has to be set by hand.
    const status = progress === 100 ? 'done' : progress > 0 ? 'in_progress' : 'not_started';
    onPatch({ progress, status });
  };
  return (
    <Sheet title={goal.title} onClose={onClose}>
      <div className="space-y-5">
        <Part label="What">
          <EditableText
            label="Goal title"
            value={goal.title}
            onCommit={(title) => title.trim() && onPatch({ title })}
            className={BOX}
            maxLength={200}
          />
        </Part>
        <Part label={`How far you are: ${shown}%`}>
          <input
            type="range"
            aria-label="Progress percent"
            min={0}
            max={100}
            step={5}
            value={shown}
            onChange={(e) => setProgress(Number(e.target.value))}
            onPointerUp={saveProgress}
            onKeyUp={saveProgress}
            onBlur={saveProgress}
            className="h-8 w-full accent-[var(--accent-edge)]"
          />
        </Part>
        <Part label="Status">
          <Chips
            label="Status"
            options={MONTH_GOAL_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
            value={goal.status}
            onChange={(s) => onPatch(statusPatch(s))}
          />
        </Part>
        <Part label="Target">
          <EditableText
            label="Target"
            placeholder="Like 20 chapters, or 5 kg"
            value={goal.target}
            onCommit={(target) => onPatch({ target })}
            className={BOX}
            maxLength={200}
          />
        </Part>
        <div className="grid grid-cols-2 gap-3">
          <Part label="Finish by">
            <input
              type="date"
              aria-label="Finish by"
              value={goal.deadline ?? ''}
              onChange={(e) => onPatch({ deadline: e.target.value || null })}
              className={cn(BOX, 'w-full')}
            />
          </Part>
          <Part label="Category">
            <select
              aria-label="Category"
              value={goal.categoryId ?? ''}
              onChange={(e) => onPatch({ categoryId: e.target.value || null })}
              className={cn(BOX, 'w-full')}
            >
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Part>
        </div>
        <div className="flex justify-end border-t-2 border-line-2 pt-3">
          <Button
            variant="ghost"
            className="-mr-3 text-bad!"
            aria-label={`Delete "${goal.title}"`}
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            <Icon name="trash" className="size-4.5" />
            Delete goal
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function AddGoal({ month, onAdd }: { month: string; onAdd: (g: MonthGoalInput) => Promise<unknown> }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex gap-2 px-5 pt-3 pb-3"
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
        placeholder="Add a goal for this month"
        aria-label="New month goal"
        maxLength={200}
        className="field flex-1"
      />
      <Button type="submit" className="h-11" loading={busy} disabled={!title.trim()}>
        Add
      </Button>
    </form>
  );
}
