import type { ReactNode } from 'react';

/** A number box with its unit behind it. */
export function Amount({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center text-[15px] text-muted">
      <span className="w-17 font-bold text-ink">{children}</span>
      {unit}
    </span>
  );
}
