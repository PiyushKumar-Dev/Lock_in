import type { ReactNode } from 'react';

/** A titled white panel that groups one set of settings. */
export function Card({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="card max-w-2xl space-y-4 p-5 sm:p-6">
      <header className="space-y-0.5">
        <h2 className="display text-xl">{title}</h2>
        {intro && <p className="text-[15px] text-muted">{intro}</p>}
      </header>
      {children}
    </section>
  );
}
