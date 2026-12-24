import { useState } from 'react';
import { taskInput, type TaskInput, type TaskScope } from '@lockin/shared';
import { Button } from '../../components/ui/Button';

/** Type a task and press Enter. Date, priority and the rest are set by pressing the task afterwards. */
export function AddTask({
  onAdd,
  scope = 'day',
  due,
  placeholder = 'Add a task',
}: {
  onAdd: (t: TaskInput) => Promise<unknown>;
  scope?: TaskScope;
  due: string | null;
  placeholder?: string;
}) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const task = taskInput.safeParse({ title, scope, due });
    if (!task.success) return;
    setBusy(true);
    try {
      await onAdd(task.data);
      setTitle('');
    } catch {
      /* toast already shown, and the text stays */
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        aria-label="New task"
        maxLength={200}
        autoComplete="off"
        enterKeyHint="done"
        className="field h-12! flex-1"
      />
      <Button type="submit" variant="secondary" loading={busy} disabled={!title.trim()} className="h-12!">
        Add
      </Button>
    </form>
  );
}
