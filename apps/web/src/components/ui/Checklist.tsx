import { useState } from 'react';
import type { CheckItemDto } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { EditableText } from './Editable';
import { newId } from '../../api/planning';

/** A small editable checklist: tick, rename (autosaves), delete, and an add box that keeps focus. */
export function Checklist({
  items,
  label,
  placeholder = 'Add…',
  onChange,
  max = 30,
}: {
  items: CheckItemDto[];
  label: string;
  placeholder?: string;
  onChange: (next: CheckItemDto[]) => void;
  max?: number;
}) {
  const [draft, setDraft] = useState('');
  const update = (id: string, p: Partial<CheckItemDto>) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  return (
    <div>
      <ul className="space-y-0.5" aria-label={label}>
        {items.map((i) => (
          <li key={i.id} className="group flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={i.done}
              onChange={(e) => update(i.id, { done: e.target.checked })}
              aria-label={`Mark "${i.title}" done`}
              className="size-4 shrink-0 accent-board dark:accent-gold"
            />
            <EditableText
              label={`${label} item`}
              value={i.title}
              onCommit={(title) =>
                title.trim() ? update(i.id, { title }) : onChange(items.filter((x) => x.id !== i.id))
              }
              className={cn('h-8 px-1', i.done && 'text-muted line-through')}
              maxLength={200}
            />
            <button
              onClick={() => onChange(items.filter((x) => x.id !== i.id))}
              aria-label={`Remove "${i.title}"`}
              className="grid size-7 shrink-0 place-items-center rounded text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bad focus:opacity-100"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {items.length < max && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = draft.trim();
            if (!title) return;
            onChange([...items, { id: newId(), title, done: false }]);
            setDraft('');
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            aria-label={`Add to ${label}`}
            maxLength={200}
            className="mt-1 h-8 w-full rounded-md border border-dashed border-line bg-transparent px-2 text-sm outline-none placeholder:text-muted focus:border-board-3 dark:focus:border-gold"
          />
        </form>
      )}
    </div>
  );
}
