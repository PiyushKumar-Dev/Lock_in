import { cn } from '../../lib/cn';

/** A category's emoji, or a dot in its colour when it has none. */
export function CategoryIcon({
  icon,
  color,
  className,
}: {
  icon?: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('grid size-5 shrink-0 place-items-center leading-none', className)}
    >
      {icon || <span className="size-2.5 rounded-full" style={{ background: color }} />}
    </span>
  );
}
