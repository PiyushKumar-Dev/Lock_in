import { cn } from '../../lib/cn';

/** One period's score as a bar with the line on it, next to the period before. */
export function ScoreMeter({
  label,
  score,
  previous,
  before,
  line,
  running,
}: {
  label: string;
  score: number | null;
  previous: number | null;
  /** What `previous` is, like "last week". */
  before: string;
  line: number;
  /** The period has only just begun, so being lower than before is not bad news yet. */
  running?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, score ?? 0));
  const change = score != null && previous != null ? score - previous : null;
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-muted">{label}</span>
        <span className="display text-[1.75rem] leading-9">{score == null ? '–' : `${score}%`}</span>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="relative mt-1.5 h-3.5 rounded-full bg-line-2"
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent shadow-[inset_0_-4px_0_var(--accent-edge)]"
          style={{ width: `${pct && Math.max(6, pct)}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: `${line}%` }}
        />
      </div>
      <p className="mt-2.5 text-sm text-muted">
        {change == null ? (
          score == null ? (
            'Nothing planned yet'
          ) : (
            `No score for ${before}`
          )
        ) : change === 0 ? (
          `The same as ${before}`
        ) : running && change < 0 ? (
          `It was ${previous}% ${before}`
        ) : (
          <>
            <b className={cn(change > 0 ? 'text-good' : 'text-bad')}>
              {change > 0 ? 'Up' : 'Down'} {Math.abs(change)}
            </b>{' '}
            from {before}
          </>
        )}
      </p>
    </div>
  );
}
