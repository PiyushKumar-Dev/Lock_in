import { cn } from '../../lib/cn';
import { MiniLock } from '../ui/Icon';

/**
 * One day as a small square: a shut lock when the day reached the line, its score when it did not, a dot when
 * something is planned, and a dashed edge for the missed day a streak is carrying.
 */
export function DayMark({
  score,
  locked,
  free = false,
  planned = false,
  chosen = false,
  strong = false,
}: {
  score: number | null;
  locked: boolean;
  free?: boolean;
  /** Something is planned on a day still to come. */
  planned?: boolean;
  /** The day being shown. */
  chosen?: boolean;
  /** Today: its score is in full ink. */
  strong?: boolean;
}) {
  return (
    <span
      className={cn(
        'grid size-9.5 shrink-0 place-items-center rounded-[0.8rem] border-[2.5px] text-sm font-extrabold',
        locked ? 'bg-accent text-on-accent' : 'bg-surface',
        chosen
          ? 'border-ink'
          : locked
            ? 'border-accent-edge'
            : free
              ? 'border-dashed border-accent-edge'
              : 'border-line group-hover:border-steel',
        !locked && !strong && 'text-muted',
      )}
    >
      {locked ? (
        <MiniLock className="size-5" />
      ) : score != null ? (
        score
      ) : planned ? (
        <span className="size-2 rounded-full bg-steel" />
      ) : null}
    </span>
  );
}
