import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ScoreLock } from '../../components/ui/ScoreLock';
import { Logo } from '../../components/ui/Logo';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-accent p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <div className="[--lock-body:var(--accent)]">
          <ScoreLock score={82} className="w-56" />
          <p className="display mt-10 max-w-md text-4xl leading-tight text-balance">
            Finish the day. Close the lock.
          </p>
          <p className="mt-4 max-w-sm text-white/80">
            Time blocks, an honest score, and friends who notice when you show up.
          </p>
        </div>
        <p className="text-sm text-white/70">© {new Date().getFullYear()} Lock-in</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm space-y-6">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <header className="space-y-1">
            <h1 className="text-2xl sm:text-3xl">{title}</h1>
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </header>
          {children}
          {footer && <div className="text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
