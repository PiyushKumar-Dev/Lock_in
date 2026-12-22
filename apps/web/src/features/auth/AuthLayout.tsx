import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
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
      <aside className="relative hidden overflow-hidden bg-board p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <div className="max-w-md space-y-4">
          <p className="text-3xl leading-tight font-semibold">
            Plan the day. <span className="text-gold">Lock in.</span> Show up again tomorrow.
          </p>
          <p className="text-white/70">
            Time-blocked days, honest scores, streaks, and friends who keep you consistent.
          </p>
        </div>
        <p className="text-sm text-white/50">© {new Date().getFullYear()} Lock-in</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm space-y-6">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </header>
          {children}
          {footer && <div className="text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
