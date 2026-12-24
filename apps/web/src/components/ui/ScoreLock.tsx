import { cn } from '../../lib/cn';

/* The body's outline, drawn from the middle of the top edge and round clockwise. */
const BODY =
  'M100 92 H150 a22 22 0 0 1 22 22 V186 a22 22 0 0 1 -22 22 H50 a22 22 0 0 1 -22 -22 V114 a22 22 0 0 1 22 -22 Z';

/**
 * Lock-in's score meter: a padlock whose edge fills up with the day's score. The shackle hangs open and
 * sinks a little with every point, then snaps shut at 100%. Colours come from the text colour around it.
 */
export function ScoreLock({ score, className }: { score: number | null; className?: string }) {
  const pct = Math.max(0, Math.min(100, score ?? 0));
  const shut = pct === 100;
  return (
    <svg
      viewBox="0 0 200 216"
      role="img"
      aria-label={
        score == null ? 'No score yet' : shut ? 'Score 100%, locked in' : `Score ${score}%, lock still open`
      }
      className={cn('overflow-visible', className)}
    >
      <path
        d="M58 130 V62 a42 42 0 0 1 84 0 V98"
        fill="none"
        strokeWidth="17"
        strokeLinecap="round"
        stroke={shut ? 'var(--accent-edge)' : 'currentColor'}
        style={{
          transform: `translateY(${shut ? 0 : -14 - (1 - pct / 100) * 14}px)`,
          transition: 'transform 420ms cubic-bezier(.3,1.7,.5,1), stroke 200ms',
        }}
      />
      {/* Hides the shackle's legs behind the body, whatever the panel's colour. */}
      <path
        d={BODY}
        fill={shut ? 'var(--accent-edge)' : 'var(--lock-body, var(--surface))'}
        className="transition-[fill] duration-200"
      />
      <path d={BODY} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="12" />
      {pct > 0 && (
        <path
          d={BODY}
          fill="none"
          stroke="var(--accent-edge)"
          strokeWidth="12"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${pct} 100`}
          className="transition-[stroke-dasharray] duration-500"
        />
      )}
      <text
        x="100"
        y="166"
        textAnchor="middle"
        className="display"
        fontSize={shut ? 42 : 48}
        fill={shut ? 'var(--on-accent)' : 'currentColor'}
      >
        {score == null ? '–' : `${score}%`}
      </text>
    </svg>
  );
}
