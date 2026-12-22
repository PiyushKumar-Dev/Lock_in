import { Link } from 'react-router-dom';
import { addDays, mondayOf } from '@lockin/shared';
import { shortDate } from '../../lib/dates';
import { heatStep } from '../../lib/score';

const ROWS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
const LEGEND = [
  [0, 'No plan'],
  [1, 'under 40%'],
  [2, '40–64%'],
  [3, '65–84%'],
  [4, '85%+'],
] as const;

/** A year of days, one column per week (Mon–Sun), coloured on the one-hue ramp. Each cell links to that day. */
export function YearHeatmap({
  year,
  scores,
  today,
  linkFor = (d) => (d === today ? '/today' : `/today?date=${d}`),
}: {
  year: number;
  scores: Map<string, number | null>;
  today: string;
  /** Where a day's square links to; return null for a plain square (e.g. on someone else's profile). */
  linkFor?: (date: string) => string | null;
}) {
  const first = mondayOf(`${year}-01-01`);
  const last = `${year}-12-31`;
  const weeks: string[][] = [];
  for (let m = first; m <= last; m = addDays(m, 7))
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  const monthStarts = weeks.map((w) => w.find((d) => d.endsWith('-01') && d.startsWith(String(year))));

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
          style={{ gridTemplateColumns: `28px repeat(${weeks.length}, 12px)` }}
        >
          <div />
          {monthStarts.map((d, i) => (
            <div key={i} className="h-4 text-[10px] leading-4 whitespace-nowrap text-muted">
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
              {...{ year, scores, today, linkFor }}
            />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
        {LEGEND.map(([s, text]) => (
          <span key={s} className="flex items-center gap-1">
            <span className="size-3 rounded-[3px]" style={{ background: `var(--heat-${s})` }} />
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
  linkFor,
}: {
  label: string;
  cells: string[];
  year: number;
  scores: Map<string, number | null>;
  today: string;
  linkFor: (date: string) => string | null;
}) {
  return (
    <>
      <div className="h-3 text-[10px] leading-3 text-muted">{label}</div>
      {cells.map((d) => {
        if (!d.startsWith(String(year)) || d > today) return <div key={d} className="size-3" />;
        const s = scores.get(d) ?? null;
        const text = `${shortDate(d)}: ${s == null ? 'no plan' : `${s}%`}`;
        const to = linkFor(d);
        if (!to)
          return (
            <span
              key={d}
              role="img"
              title={text}
              aria-label={text}
              className="size-3 rounded-[3px]"
              style={{ background: `var(--heat-${heatStep(s)})` }}
            />
          );
        return (
          <Link
            key={d}
            to={to}
            title={text}
            aria-label={text}
            className="size-3 rounded-[3px] outline-offset-1 hover:outline hover:outline-1 hover:outline-ink"
            style={{ background: `var(--heat-${heatStep(s)})` }}
          />
        );
      })}
    </>
  );
}
