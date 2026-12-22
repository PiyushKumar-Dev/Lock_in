import { signed } from '../../lib/score';
import { cn } from '../../lib/cn';

/** A meter ring: fill = score, track = a lighter step. The delta compares with the named previous period. */
export function ScoreRing({
  label,
  score,
  previous,
  vs,
}: {
  label: string;
  score: number | null;
  previous: number | null;
  vs: string;
}) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score ?? 0));
  const delta = score != null && previous != null ? score - previous : null;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-4">
      <svg
        viewBox="0 0 80 80"
        className="size-20 shrink-0 -rotate-90"
        role="img"
        aria-label={`${label}: ${score == null ? 'no plan' : `${score}%`}`}
      >
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--line-2)" strokeWidth="8" />
        {pct > 0 && (
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke="var(--chart-bar)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
            className="transition-[stroke-dasharray] duration-500"
          />
        )}
      </svg>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{label}</p>
        <p className="text-3xl font-semibold">{score == null ? '–' : `${score}%`}</p>
        <p className="text-xs text-muted">
          {delta == null ? (
            `no data for ${vs}`
          ) : (
            <>
              <span className={cn('font-semibold', delta > 0 ? 'text-good' : delta < 0 ? 'text-bad' : '')}>
                {delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {signed(delta)}
              </span>{' '}
              vs {vs}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
