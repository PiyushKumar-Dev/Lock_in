import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { NextUpToday } from '../../features/focus/NextUp';
import { countdown, endedUnattended, leftMs, type FocusSession } from '../../features/focus/session';
import { useOpenTimer } from '../../features/focus/useLockIn';
import { useTick } from '../../features/focus/useSession';
import { CategoryIcon } from '../../features/sections/CategoryIcon';
import { cn } from '../../lib/cn';
import { LockBuddy } from '../lock/LockBuddy';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { isOn, useNav } from './useNav';

const tab = 'flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold';

/** The bar at the bottom on phones: the main pages, "More" for the rest, and the lock in the middle. */
export function PhoneBar({ session }: { session: FocusSession | null }) {
  const { pathname } = useLocation();
  const nav = useNav();
  const [open, setOpen] = useState<'more' | 'lock' | null>(null);
  const openTimer = useOpenTimer();
  const [today] = nav.group('day');
  const [progress] = nav.group('progress');
  const people = nav.group('people');
  const left = [today, progress].filter((n) => n !== undefined);
  const rest = !left.some((n) => isOn(pathname, n.to)) && !people.some((n) => isOn(pathname, n.to));
  const link = (n: (typeof people)[number], active: boolean) => (
    <Link
      key={n.to}
      to={n.to}
      aria-current={active ? 'page' : undefined}
      className={cn(tab, active ? 'text-ink' : 'text-muted')}
    >
      {n.icon}
      {n.label}
    </Link>
  );

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(4.5rem+env(safe-area-inset-bottom))] border-t-2 border-line-2 bg-surface px-1.5 pb-[env(safe-area-inset-bottom)]"
      >
        {left.map((n) => link(n, isOn(pathname, n.to)))}
        <button
          type="button"
          aria-label={session ? 'Open the timer' : 'Lock in'}
          onClick={(e) => {
            if (session) openTimer(e);
            else if (pathname === '/today') window.scrollTo({ top: 0, behavior: 'smooth' });
            else setOpen('lock');
          }}
          className="relative flex flex-[1.15] flex-col items-center justify-end pb-2 text-xs font-extrabold"
        >
          <LockBuddy
            mood={session ? (session.pausedAt ? 'sleepy' : 'focus') : 'ready'}
            open={false}
            className={cn('absolute left-1/2 w-18 -translate-x-1/2', session ? '-top-9' : '-top-7.5')}
          />
          {session && <TimeLeft session={session} />}
        </button>
        {people[0] &&
          link(
            people[0],
            people.some((n) => isOn(pathname, n.to)),
          )}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen('more')}
          className={cn(tab, rest ? 'text-ink' : 'text-muted')}
        >
          <Icon name="dots" className="size-5.5" strokeWidth={3.2} />
          More
        </button>
      </nav>
      {open === 'lock' && !session && (
        <Sheet title="Lock in" onClose={() => setOpen(null)}>
          <NextUpToday />
        </Sheet>
      )}
      {open === 'more' && <More onClose={() => setOpen(null)} />}
    </>
  );
}

function TimeLeft({ session }: { session: FocusSession }) {
  const now = useTick(session);
  return <span>{endedUnattended(session, now) ? "Time's up" : countdown(leftMs(session, now))}</span>;
}

/** Every page that has no place in the bar. */
function More({ onClose }: { onClose: () => void }) {
  const nav = useNav();
  const cell = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-3.5 text-[15px] font-bold',
      isActive ? 'bg-selected text-on-selected' : 'bg-line-2/60 hover:bg-line-2',
    );
  const pages = [
    ...nav.group('day').slice(1),
    ...nav.group('people').slice(1),
    ...nav.group('mine'),
    ...nav.group('account'),
  ];
  return (
    <Sheet title="More" onClose={onClose}>
      <nav aria-label="More pages" className="grid grid-cols-3 gap-2">
        {nav.categories.map((c) => (
          <NavLink key={c.id} to={`/c/${c.id}`} onClick={onClose} className={cell}>
            <CategoryIcon icon={c.icon} color={c.color} className="size-5.5 text-xl" />
            <span className="max-w-full truncate">{c.name}</span>
          </NavLink>
        ))}
        {pages.map((n) => (
          <NavLink key={n.to} to={n.to} onClick={onClose} className={cell}>
            {n.icon}
            <span className="max-w-full truncate">{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <Link
        to="/settings/categories"
        onClick={onClose}
        className="mt-3 grid h-12 place-items-center rounded-2xl font-bold text-muted hover:bg-line-2 hover:text-ink"
      >
        Add or change categories
      </Link>
    </Sheet>
  );
}
