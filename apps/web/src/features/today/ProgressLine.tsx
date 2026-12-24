import { cn } from '../../lib/cn';
import { MiniLock } from '../../components/ui/Icon';
import { blocksToLine } from './moment';

/** The day's score as a bar, with a mark at the score that locks the day, and what is still missing. */
export function ProgressLine({
  score,
  line,
  totals,
  open,
  when = 'today',
  className,
}: {
  score: number | null;
  line: number;
  totals: { credit: number; missed: number; total: number };
  open: number;
  when?: 'today' | 'past' | 'future';
  className?: string;
}) {
  const pct = score ?? 0;
  const locked = pct >= line;
  const more = blocksToLine(totals, open, line);
  const day = when === 'today' ? 'Today' : 'This day';
  return (
    <div className={className}>
      <div
        role="meter"
        aria-label={`${day}'s score`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="relative h-3.5 rounded-full bg-line-2"
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent shadow-[inset_0_-4px_0_var(--accent-edge)] transition-[width] duration-500"
          style={{ width: `${pct && Math.max(6, pct)}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: `${line}%` }}
        />
      </div>
      <p
        className={cn(
          'mt-3 flex items-center gap-1.5 text-sm font-semibold',
          locked ? 'text-ink' : 'text-muted',
        )}
      >
        {locked && <MiniLock className="size-4.5" />}
        {locked
          ? pct === 100
            ? `${day} is locked, with everything done.`
            : `${day} is locked at ${pct}%.`
          : when === 'past'
            ? `This day reached ${pct}%. It needed ${line}% to lock.`
            : when === 'future'
              ? 'Pass the black line on the day to lock it.'
              : more === null
                ? 'Finish what you can. Every block still counts.'
                : more === 1
                  ? 'One more and today is locked.'
                  : `${more} more and today is locked.`}
      </p>
    </div>
  );
}
