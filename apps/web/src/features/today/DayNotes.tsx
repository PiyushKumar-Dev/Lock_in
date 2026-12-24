import { useRef, useState } from 'react';

export function DayNotes({
  notes,
  onSave,
  placeholder = 'Anything worth remembering about this day',
}: {
  notes: string;
  onSave: (n: string) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commit = (v: string) => {
    clearTimeout(timer.current);
    if (v !== notes) onSave(v);
  };
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <label htmlFor="day-notes" className="text-sm font-semibold">
        Notes
      </label>
      <textarea
        id="day-notes"
        rows={4}
        maxLength={5000}
        placeholder={placeholder}
        value={draft ?? notes}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(v), 800);
        }}
        onBlur={() => {
          if (draft !== null) commit(draft);
          setDraft(null);
        }}
        className="mt-2 w-full rounded-lg border border-line bg-paper p-3 text-sm outline-none focus:border-board-3 dark:focus:border-gold"
      />
    </section>
  );
}
