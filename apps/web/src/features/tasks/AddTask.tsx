import { useState } from 'react';
import { TASK_SCOPES, taskInput, type TaskInput, type TaskScope } from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { PRIORITY_LABEL, SCOPE_LABEL } from './TaskRow';

const field =
  'h-10 rounded-lg border border-line bg-surface px-2 text-sm outline-none focus:border-board-3 dark:focus:border-gold';

/** One-line task composer. Enter adds; the title clears and keeps focus for the next one. */
export function AddTask({
  onAdd,
  defaults,
  compact,
}: {
  onAdd: (t: TaskInput) => Promise<unknown>;
  defaults?: { scope?: TaskScope; due?: string | null };
  compact?: boolean;
}) {
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<TaskScope>(defaults?.scope ?? 'day');
  const [priority, setPriority] = useState<1 | 2 | 3>(2);
  const [due, setDue] = useState(defaults?.due ?? '');
  const [budget, setBudget] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const parsed = taskInput.safeParse({
      title,
      scope,
      priority,
      due: due || null,
      budget: scope === 'personal' && budget !== '' ? Number(budget) : null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the task');
      return;
    }
    setBusy(true);
    try {
      await onAdd(parsed.data);
      setTitle('');
      setBudget('');
      setError(null);
    } catch {
      /* toast already shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="min-w-48 flex-1">
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          placeholder={compact ? 'Add a task for this day…' : 'What needs doing?'}
          aria-label="New task"
          aria-invalid={!!error || undefined}
          maxLength={200}
          className={`${field} w-full px-3`}
        />
        {error && <p className="mt-1 text-xs text-bad">{error}</p>}
      </div>
      <select
        aria-label="New task priority"
        value={priority}
        onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}
        className={field}
      >
        {([1, 2, 3] as const).map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABEL[p]}
          </option>
        ))}
      </select>
      {!compact && (
        <>
          <select
            aria-label="New task scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as TaskScope)}
            className={field}
          >
            {TASK_SCOPES.map((s) => (
              <option key={s} value={s}>
                {SCOPE_LABEL[s]}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="New task due date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className={field}
          />
          {scope === 'personal' && (
            <input
              type="number"
              min={0}
              inputMode="decimal"
              placeholder="Budget"
              aria-label="New task budget"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className={`${field} w-28`}
            />
          )}
        </>
      )}
      <Button type="submit" loading={busy}>
        Add
      </Button>
    </form>
  );
}
