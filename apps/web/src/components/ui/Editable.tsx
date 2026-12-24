import { useRef, useState, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

/* 16px on phones, where anything smaller makes the page zoom in. */
const base =
  'h-10 w-full rounded-lg border-2 border-transparent bg-transparent px-2 text-base outline-none transition-colors hover:border-line focus:border-ink focus:bg-surface sm:text-[15px]';

type Common = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  label: string;
  delay?: number;
};

/**
 * Inline editor that autosaves: commits after `delay` ms of no typing, and immediately on blur / Enter.
 * Keeps a local draft while focused so server responses never fight the cursor.
 */
function useDraft<T>(value: T, commit: (v: T) => void, delay: number) {
  const [draft, setDraft] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const last = useRef(value);
  const flush = (v: T) => {
    clearTimeout(timer.current);
    if (v !== last.current) {
      last.current = v;
      commit(v);
    }
  };
  return {
    shown: draft ?? value,
    change(v: T) {
      setDraft(v);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(v), delay);
    },
    blur() {
      if (draft !== null) flush(draft);
      setDraft(null);
    },
    sync() {
      last.current = value;
    },
  };
}

export function EditableText({
  value,
  onCommit,
  label,
  delay = 600,
  className,
  ...rest
}: Common & { value: string; onCommit: (v: string) => void }) {
  const d = useDraft(value, onCommit, delay);
  return (
    <input
      aria-label={label}
      value={d.shown}
      onFocus={d.sync}
      onChange={(e) => d.change(e.target.value)}
      onBlur={d.blur}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={cn(base, className)}
      {...rest}
    />
  );
}

export function EditableNumber({
  value,
  onCommit,
  label,
  delay = 600,
  className,
  min = 0,
  max = 1440,
  decimals = 0,
  step = 5,
  ...rest
}: Common & {
  value: number | null;
  onCommit: (v: number | null) => void;
  min?: number;
  max?: number;
  /** Digits kept after the point (0 = whole numbers). */
  decimals?: number;
  step?: number;
}) {
  const f = 10 ** decimals;
  const d = useDraft<string>(
    value == null ? '' : String(value),
    (s) => {
      const n = s.trim() === '' ? null : Math.round(Number(s) * f) / f;
      onCommit(n == null || Number.isNaN(n) ? null : Math.max(min, Math.min(max, n)));
    },
    delay,
  );
  return (
    <input
      aria-label={label}
      inputMode={decimals ? 'decimal' : 'numeric'}
      type="number"
      min={min}
      max={max}
      step={step}
      value={d.shown}
      onFocus={d.sync}
      onChange={(e) => d.change(e.target.value)}
      onBlur={d.blur}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={cn(
        base,
        'text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
        className,
      )}
      {...rest}
    />
  );
}

export function TimeInput({
  value,
  onCommit,
  label,
  className,
  ...rest
}: Common & { value: string | null; onCommit: (v: string | null) => void }) {
  const d = useDraft<string>(value ?? '', (s) => onCommit(s || null), 900);
  return (
    <input
      aria-label={label}
      type="time"
      value={d.shown}
      onFocus={d.sync}
      onChange={(e) => d.change(e.target.value)}
      onBlur={d.blur}
      className={cn(base, 'tabular-nums', className)}
      {...rest}
    />
  );
}
