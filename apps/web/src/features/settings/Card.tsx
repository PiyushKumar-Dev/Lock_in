import type { ReactNode } from 'react';

/** A titled white box that groups one set of settings. */
export function Card({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="max-w-2xl space-y-4 rounded-xl border border-line bg-surface p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {intro && <p className="text-sm text-muted">{intro}</p>}
      </header>
      {children}
    </section>
  );
}
