import { useId, useState } from 'react';
import type { CategoryDto } from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { clock } from '../../lib/dates';
import { parsePlan, type PlannedLine } from '../../lib/parsePlan';

/** The section a title belongs to, when it starts with that section's name ("Maths chapter 3" → Maths). */
export function categoryFor(title: string, categories: readonly CategoryDto[]): string | null {
  const t = title.trim().toLowerCase();
  const hit = categories
    .filter((c) => {
      const n = c.name.trim().toLowerCase();
      return n && (t === n || t.startsWith(`${n} `));
    })
    .sort((a, b) => b.name.length - a.name.length)[0];
  return hit?.id ?? null;
}

const inMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/** Plan by typing: "Maths 45, Gym 6pm" becomes two blocks. What it understood shows below while you type. */
export function QuickAdd({
  onAdd,
  autoFocus,
  className,
}: {
  onAdd: (lines: PlannedLine[]) => void;
  autoFocus?: boolean;
  className?: string;
}) {
  const [text, setText] = useState('');
  const hint = useId();
  const lines = parsePlan(text);
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (!lines.length) return;
        onAdd(lines);
        setText('');
      }}
    >
      <div className="flex gap-2">
        <input
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="done"
          aria-label="Add to the plan"
          aria-describedby={hint}
          placeholder="Add: Maths 45, Gym 6pm"
          className="field h-12! flex-1"
        />
        <Button type="submit" variant="secondary" disabled={!lines.length} className="h-12!">
          Add
        </Button>
      </div>
      <p id={hint} aria-live="polite" className="mt-2 text-sm text-muted empty:hidden">
        {lines.map((l, i) => (
          <span key={i}>
            {i > 0 && ', then '}
            <b className="font-bold text-ink">{l.title}</b>{' '}
            {l.fixedStart ? `at ${clock(inMinutes(l.fixedStart))} for ` : 'for '}
            {l.plannedMin} min
          </span>
        ))}
      </p>
    </form>
  );
}
