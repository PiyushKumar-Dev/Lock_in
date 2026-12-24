import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { daysBetween } from '@lockin/shared';
import { cn } from '../../lib/cn';

/*
 * Two small charts, drawn with plain elements: columns for one value per day, and a line for measurements.
 * There is one series in each, so no legend. Pointing at a mark (or reaching it with Tab) shows its numbers,
 * and the same words are read out.
 */

/** The next round number above a value: 1, 2, 2.5 or 5 times a power of ten. */
function roundUp(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/** The bubble with a mark's numbers. `at` is how far along the chart the mark is, so it never leaves it. */
function Bubble({ at, title, text, bottom }: { at: number; title: string; text: string; bottom: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ bottom }}
      className={cn(
        'pointer-events-none absolute z-10 mb-2 hidden rounded-xl bg-ink px-3 py-2 text-left text-sm leading-snug whitespace-nowrap text-paper group-hover:block group-focus-visible:block',
        at < 0.25 ? 'left-0' : at > 0.75 ? 'right-0' : 'left-1/2 -translate-x-1/2',
      )}
    >
      <span className="block font-bold">{title}</span>
      {text}
    </span>
  );
}

export interface BarItem {
  id: string;
  /** Under the column. With many columns only every seventh is written. */
  label: string;
  value: number | null;
  title: string;
  text: string;
  /** The value reached the line: the column takes the colour of your lock. */
  strong: boolean;
  /** Makes the column a link. */
  to?: string;
}

/** One column per day, with an optional line to reach. */
export function Bars({
  label,
  items,
  line,
  max,
  unit = '',
  height = 'h-52',
}: {
  label: string;
  items: readonly BarItem[];
  line?: number | null;
  /** The top of the scale. Without it the scale fits the values. */
  max?: number;
  unit?: string;
  height?: string;
}) {
  const top = max ?? roundUp(Math.max(line ?? 0, ...items.map((i) => i.value ?? 0)));
  const every = items.length > 10 ? 7 : 1;
  const up = (v: number) => `${(v / top) * 100}%`;
  const scale = (v: number, text: ReactNode) => (
    <span className="absolute left-full ml-2 translate-y-1/2 whitespace-nowrap" style={{ bottom: up(v) }}>
      {text}
    </span>
  );
  return (
    <div role="group" aria-label={label} className="pt-3 pr-13 text-[13px] font-semibold text-muted">
      <div className={cn('relative flex gap-0.5 border-b border-line', height)}>
        <span className="absolute inset-x-0 top-0 border-t border-line-2" />
        <span className="absolute inset-x-0 top-1/2 border-t border-line-2" />
        {(!line || top - line > top / 8) && scale(top, `${top.toLocaleString()}${unit}`)}
        {items.map((b, i) => {
          const body = (
            <>
              <span
                className={cn(
                  'mx-auto w-full max-w-6 rounded-t',
                  b.strong
                    ? 'border-2 border-b-0 border-accent-edge bg-accent group-hover:brightness-105'
                    : 'bg-line group-hover:bg-steel',
                )}
                style={{ height: b.value ? `max(4px, ${up(Math.min(b.value, top))})` : 0 }}
              />
              <Bubble
                at={items.length > 1 ? i / (items.length - 1) : 0.5}
                title={b.title}
                text={b.text}
                bottom={up(Math.min(b.value ?? 0, top))}
              />
            </>
          );
          const box = 'group relative flex h-full min-w-0 flex-1 items-end rounded-t';
          const name = `${b.title}: ${b.text}`;
          return b.to ? (
            <Link key={b.id} to={b.to} aria-label={name} className={box}>
              {body}
            </Link>
          ) : (
            <span key={b.id} role="img" aria-label={name} className={box}>
              {body}
            </span>
          );
        })}
        {!!line && line <= top && (
          <span
            className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-muted"
            style={{ bottom: up(line) }}
          />
        )}
        {!!line &&
          line <= top &&
          scale(line, <span className="font-bold text-ink">{`${line.toLocaleString()}${unit}`}</span>)}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex h-5 gap-0.5">
        {items.map((b, i) => (
          <span key={b.id} className="flex min-w-0 flex-1 justify-center">
            <span className="whitespace-nowrap">{(items.length - 1 - i) % every === 0 ? b.label : ''}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export interface TrendPoint {
  date: string;
  label: string;
  value: number;
}

/** Measurements over time. Points sit where their date is, so a gap of a month looks like one. */
export function TrendLine({
  label,
  points,
  unit,
}: {
  label: string;
  points: readonly TrendPoint[];
  unit: string;
}) {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const span = Math.max(1, daysBetween(first.date, last.date));
  const values = points.map((p) => p.value);
  const lo = Math.floor(Math.min(...values) - 1);
  const hi = Math.ceil(Math.max(...values) + 1);
  const at = (p: TrendPoint) => ({
    x: daysBetween(first.date, p.date) / span,
    y: (p.value - lo) / (hi - lo),
  });
  return (
    <div role="group" aria-label={label} className="pt-3 pr-15 pl-2 text-[13px] font-semibold text-muted">
      <div className="relative h-40 border-b border-line">
        <span className="absolute -inset-x-2 top-0 border-t border-line-2" />
        <span className="absolute -inset-x-2 top-1/2 border-t border-line-2" />
        {[hi, lo].map((v, i) => (
          <span
            key={v}
            className={cn(
              'absolute left-full ml-4 whitespace-nowrap',
              i ? 'bottom-0 translate-y-1/2' : '-top-2.5',
            )}
          >
            {v} {unit}
          </span>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polyline
            points={points.map((p) => `${at(p).x * 100},${100 - at(p).y * 100}`).join(' ')}
            fill="none"
            stroke="var(--accent-edge)"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {points.map((p) => {
          const { x, y } = at(p);
          return (
            <span
              key={p.date}
              role="img"
              tabIndex={0}
              aria-label={`${p.label}: ${p.value} ${unit}`}
              className="group absolute grid size-6 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full"
              style={{ left: `${x * 100}%`, bottom: `${y * 100}%` }}
            >
              <span className="size-3 rounded-full bg-accent-edge ring-2 ring-surface group-hover:scale-125" />
              <Bubble at={x} title={p.label} text={`${p.value} ${unit}`} bottom="100%" />
            </span>
          );
        })}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between">
        <span>{first.label}</span>
        <span>{last.label}</span>
      </div>
    </div>
  );
}
