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
    <section className="card p-5 sm:p-6">
      <label htmlFor="day-notes" className="display text-xl">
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
        className="mt-3 block w-full rounded-2xl border-2 border-line bg-surface p-3.5 text-base outline-none placeholder:text-muted/80 focus:border-ink"
      />
    </section>
  );
}
