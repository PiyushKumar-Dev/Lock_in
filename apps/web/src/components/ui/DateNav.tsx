import { addDays, ymd } from '@lockin/shared';
import { Button } from './Button';

/** ← Today → plus a date picker. */
export function DateNav({
  date,
  today,
  onChange,
}: {
  date: string;
  today: string;
  onChange: (d: string) => void;
}) {
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label="Choose day">
      <Button variant="secondary" onClick={() => onChange(addDays(date, -1))} aria-label="Previous day">
        ←
      </Button>
      <Button variant="secondary" onClick={() => onChange(today)} disabled={date === today}>
        Today
      </Button>
      <Button variant="secondary" onClick={() => onChange(addDays(date, 1))} aria-label="Next day">
        →
      </Button>
      <input
        type="date"
        value={date}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label="Go to date"
        className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
      />
    </nav>
  );
}

/** Reads ?date= (falls back to today) and keeps it in the URL. */
export function useDateParam(
  params: URLSearchParams,
  setParams: (p: URLSearchParams, o?: { replace?: boolean }) => void,
  today: string,
) {
  const raw = params.get('date');
  const date = raw && ymd.safeParse(raw).success ? raw : today;
  const setDate = (d: string) => {
    const next = new URLSearchParams(params);
    if (d === today) next.delete('date');
    else next.set('date', d);
    setParams(next, { replace: true });
  };
  return [date, setDate] as const;
}
