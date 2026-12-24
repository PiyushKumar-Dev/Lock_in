import { useState } from 'react';
import type { CheckItemDto } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { newId } from '../../api/planning';
import { Check } from './Check';
import { EditableText } from './Editable';
import { Icon } from './Icon';

/** A small editable checklist: tick, rename (autosaves), delete, and an add box that keeps focus. */
export function Checklist({
  items,
  label,
  placeholder = 'Add something',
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
  const remove = (id: string) => onChange(items.filter((x) => x.id !== id));
  return (
    <div>
      <ul aria-label={label}>
        {items.map((i) => (
          <li key={i.id} className="group flex items-center gap-1">
            <Check
              checked={i.done}
              onChange={(done) => update(i.id, { done })}
              label={`Mark "${i.title}" done`}
            />
            <EditableText
              label={`${label} item`}
              value={i.title}
              onCommit={(title) => (title.trim() ? update(i.id, { title }) : remove(i.id))}
              className={cn('px-1.5', i.done && 'text-muted line-through')}
              maxLength={200}
            />
            <button
              type="button"
              onClick={() => remove(i.id)}
              aria-label={`Remove "${i.title}"`}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bad focus:opacity-100 pointer-coarse:opacity-100"
            >
              <Icon name="cross" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {items.length < max && (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            const title = draft.trim();
            if (!title) return;
            onChange([...items, { id: newId(), title, done: false }]);
            setDraft('');
          }}
        >
          <span className="grid size-9 shrink-0 place-items-center text-muted" aria-hidden="true">
            <Icon name="plus" className="size-4.5" strokeWidth={3} />
          </span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            aria-label={`Add to ${label}`}
            maxLength={200}
            className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-1.5 text-base outline-none placeholder:text-muted focus:bg-line-2"
          />
          {draft.trim() && (
            <button
              type="submit"
              className="h-10 rounded-lg px-3 text-[15px] font-bold text-ink hover:bg-line-2"
            >
              Add
            </button>
          )}
        </form>
      )}
    </div>
  );
}
