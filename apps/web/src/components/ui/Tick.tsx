import type { BlockStatus } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { Icon, type IconName } from './Icon';

const LOOK: Record<BlockStatus, { icon: IconName; look: string }> = {
  pending: {
    icon: 'check',
    look: 'border-line text-transparent group-hover:border-good group-hover:text-good',
  },
  done: { icon: 'check', look: 'border-good bg-good text-surface' },
  partial: { icon: 'dash', look: 'border-warn text-warn' },
  missed: { icon: 'cross', look: 'border-bad text-bad' },
};

/** The round tick at the end of a row: one tap marks it done, another takes it back. */
export function Tick({
  status,
  name,
  onChange,
}: {
  status: BlockStatus;
  name: string;
  onChange: (s: 'done' | 'pending') => void;
}) {
  const { icon, look } = LOOK[status];
  return (
    <button
      type="button"
      aria-pressed={status === 'done'}
      aria-label={`Mark ${name} done`}
      onClick={() => onChange(status === 'done' ? 'pending' : 'done')}
      className="group grid size-12 shrink-0 place-items-center rounded-full"
    >
      <span
        className={cn(
          'grid size-8 place-items-center rounded-full border-3 transition-[background-color,border-color,scale] group-active:scale-85',
          look,
        )}
      >
        <Icon name={icon} className="size-4.5" strokeWidth={3.8} />
      </span>
    </button>
  );
}
