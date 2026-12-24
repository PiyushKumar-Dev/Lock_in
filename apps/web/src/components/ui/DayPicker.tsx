import { useRef, type ReactNode } from 'react';
import { addDays } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { relDay, shortDate, weekdayShort } from '../../lib/dates';
import { Icon } from './Icon';
import { StepNav } from './StepNav';

/** A date that opens the calendar when pressed. */
export function DateButton({
  date,
  onChange,
  children,
  className,
}: {
  date: string;
  onChange: (d: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className="relative inline-flex max-w-full">
      <button
        type="button"
        title="Choose another day"
        onClick={() => {
          const el = input.current;
          if (el?.showPicker) el.showPicker();
          else el?.focus();
        }}
        className={cn('flex min-w-0 items-center gap-1', className)}
      >
        <span className="truncate">{children}</span>
        <Icon name="down" className="size-[0.8em] text-muted" strokeWidth={3} />
      </button>
      <input
        ref={input}
        type="date"
        value={date}
        aria-label="Go to a day"
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="pointer-events-none absolute inset-0 -z-10 text-base opacity-0"
        tabIndex={-1}
      />
    </span>
  );
}

/** The day you are looking at, with an arrow on each side of the calendar. */
export function DayPicker({
  date,
  today,
  onChange,
}: {
  date: string;
  today: string;
  onChange: (d: string) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <DateButton date={date} onChange={onChange} className="display text-xl">
        {relDay(date, today) ?? `${weekdayShort(date)}, ${shortDate(date)}`}
      </DateButton>
      <StepNav unit="day" onStep={(by) => onChange(addDays(date, by))} />
    </div>
  );
}
