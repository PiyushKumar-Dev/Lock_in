import type { ReactNode } from 'react';

/** The look of a box inside a sheet, for the inputs that save as you type. */
export const BOX = 'field h-11! rounded-xl!';

/** One labelled part of a sheet. The control inside names itself for screen readers. */
export function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p aria-hidden="true" className="text-sm font-bold text-muted">
        {label}
      </p>
      {children}
    </div>
  );
}
