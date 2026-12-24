import { cn } from '../../lib/cn';
import { Icon } from './Icon';

/** Two arrows to go back and forward through days, weeks, months or years. */
export function StepNav({
  unit,
  onStep,
  canNext = true,
  className,
}: {
  unit: 'day' | 'week' | 'month' | 'year';
  onStep: (by: -1 | 1) => void;
  canNext?: boolean;
  className?: string;
}) {
  const arrow =
    'grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-line-2 hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent';
  return (
    <nav
      aria-label={`Choose ${unit}`}
      className={cn('flex shrink-0 gap-1 rounded-2xl bg-surface p-1', className)}
    >
      <button type="button" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)} className={arrow}>
        <Icon name="back" />
      </button>
      <button
        type="button"
        aria-label={`Next ${unit}`}
        onClick={() => onStep(1)}
        disabled={!canNext}
        className={arrow}
      >
        <Icon name="next" />
      </button>
    </nav>
  );
}
