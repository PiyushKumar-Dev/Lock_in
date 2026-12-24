import { cn } from '../../lib/cn';
import { Icon } from './Icon';

/** A round checkbox for lists of small things. Rows with a status use Tick instead. */
export function Check({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <label className={cn('grid size-9 shrink-0 cursor-pointer place-items-center', className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        className="peer sr-only"
      />
      <span className="grid size-6 place-items-center rounded-full border-[2.5px] border-line text-transparent transition-colors peer-checked:border-good peer-checked:bg-good peer-checked:text-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring hover:border-good">
        <Icon name="check" className="size-3.5" strokeWidth={4.4} />
      </span>
    </label>
  );
}
