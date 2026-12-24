import { Link } from 'react-router-dom';
import { addDays, mondayOf } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { shortDate } from '../../lib/dates';

const ROWS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
const LOOK = {
  none: 'bg-line-2',
  under: 'bg-accent/45',
  locked: 'bg-accent shadow-[inset_0_0_0_2px_var(--accent-edge)]',
};
const lookOf = (score: number | null, line: number) =>
  score == null ? LOOK.none : score >= line ? LOOK.locked : LOOK.under;

/** A year of days, one column per week from Monday to Sunday. Days that reached the line stand out as locked. */
export function YearHeatmap({
  year,
  scores,
  today,
  line,
  linkFor = (d) => (d === today ? '/today' : `/today?date=${d}`),
}: {
  year: number;
  scores: Map<string, number | null>;
  today: string;
  line: number;
  /** Where a day's square links to; return null for a plain square (e.g. on someone else's profile). */
  linkFor?: (date: string) => string | null;
}) {
  const last = `${year}-12-31`;
  const weeks: string[][] = [];
  for (let m = mondayOf(`${year}-01-01`); m <= last; m = addDays(m, 7))
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  const monthStarts = weeks.map((w) => w.find((d) => d.endsWith('-01') && d.startsWith(String(year))));
  const legend = [
    [LOOK.none, 'No plan'],
    [LOOK.under, `Under ${line}%`],
    [LOOK.locked, 'Locked'],
  ] as const;

  return (
    <div>
      {/* On narrow screens start scrolled to the newest weeks. */}
      <div
        className="overflow-x-auto pb-1"
        ref={(el) => {
          if (el) el.scrollLeft = el.scrollWidth;
        }}
      >
        <div
          className="inline-grid gap-[3px]"
          style={{ gridTemplateColumns: `30px repeat(${weeks.length}, 13px)` }}
        >
          <div />
          {monthStarts.map((d, i) => (
            <div key={i} className="h-5 text-xs leading-4 whitespace-nowrap text-muted">
              {d
                ? new Date(`${d}T00:00:00Z`).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' })
                : ''}
            </div>
          ))}
          {ROWS.map((label, row) => (
            <Row
              key={row}
              label={label}
              cells={weeks.map((w) => w[row]!)}
              {...{ year, scores, today, line, linkFor }}
            />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        {legend.map(([look, text]) => (
          <span key={text} className="flex items-center gap-1.5">
            <span className={cn('size-3.5 rounded-[4px]', look)} />
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

function Row({
  label,
  cells,
  year,
  scores,
  today,
  line,
  linkFor,
}: {
  label: string;
  cells: string[];
  year: number;
  scores: Map<string, number | null>;
  today: string;
  line: number;
  linkFor: (date: string) => string | null;
}) {
  return (
    <>
      <div className="h-3.25 text-xs leading-3 text-muted">{label}</div>
      {cells.map((d) => {
        if (!d.startsWith(String(year)) || d > today) return <div key={d} className="size-3.25" />;
        const s = scores.get(d) ?? null;
        const text = `${shortDate(d)}: ${s == null ? 'no plan' : `${s}%`}`;
        const to = linkFor(d);
        const look = cn('size-3.25 rounded-[4px]', lookOf(s, line));
        if (!to) return <span key={d} role="img" title={text} aria-label={text} className={look} />;
        return (
          <Link
            key={d}
            to={to}
            title={text}
            aria-label={text}
            className={cn(look, 'hover:outline-2 hover:outline-offset-0 hover:outline-ink')}
          />
        );
      })}
    </>
  );
}
