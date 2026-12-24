import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { Logo } from '../../components/ui/Logo';

/** Sign-in and sign-up. The lock keeps you company, and covers its eyes while you type a password. */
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
  const [secret, setSecret] = useState(false);
  const mood = secret ? 'shy' : 'ready';
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col items-center justify-between p-10 lg:flex">
        <Link to="/" className="self-start">
          <Logo />
        </Link>
        <div className="text-center">
          <LockBuddy mood={mood} open={!secret} className="mx-auto w-72 pt-10" />
          <p className="display mt-12 text-4xl leading-tight">
            Press the lock.
            <br />
            Do one thing.
          </p>
          <p className="mx-auto mt-3 max-w-xs text-lg text-muted">
            Come back tomorrow, and your lock starts to change.
          </p>
        </div>
        <span />
      </aside>
      <main className="flex justify-center bg-surface px-5 pt-6 pb-12 sm:px-8 lg:items-center">
        <div
          className="w-full max-w-sm space-y-6"
          onFocus={(e) => setSecret(e.target instanceof HTMLInputElement && e.target.type === 'password')}
          onBlur={() => setSecret(false)}
        >
          <div className="lg:hidden">
            <Link to="/">
              <Logo />
            </Link>
            <LockBuddy mood={mood} open={!secret} className="mx-auto mt-6 w-28" />
          </div>
          <header className="space-y-1">
            <h1 className="text-3xl">{title}</h1>
            {subtitle && <p className="text-muted">{subtitle}</p>}
          </header>
          {children}
          {footer && <div className="text-center text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
