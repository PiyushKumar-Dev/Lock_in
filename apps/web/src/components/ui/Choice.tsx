import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '../../lib/cn';

export interface Option<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Read out instead of the label. */
  name?: string;
}

/** Separate chips to pick one from: lengths, ideas, filters. */
export function Chips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={o.name}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="chip"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const track = 'flex gap-1 rounded-2xl bg-surface p-1';
const tab = 'grid h-10 flex-1 place-items-center rounded-xl px-3 text-[15px] font-bold whitespace-nowrap';
const on = 'bg-selected text-on-selected shadow-[0_3px_0_var(--accent-edge)]';
const off = 'text-muted hover:bg-line-2 hover:text-ink';

/** One bar with a few options side by side, one of them chosen. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn(track, className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={o.name}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(tab, o.value === value ? on : off)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The same bar, made of links to pages that belong together. */
export function LinkSegments({
  label,
  items,
  className,
}: {
  label: string;
  items: ReadonlyArray<{ to: string; label: string }>;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn(track, 'overflow-x-auto', className)}>
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} className={({ isActive }) => cn(tab, isActive ? on : off)}>
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}
