import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { authApi } from '../../api/auth';
import { useFocusSession } from '../../features/focus/session';
import { cn } from '../../lib/cn';
import { useOnline } from '../../lib/offline';
import { useWide } from '../../lib/useWide';
import { GoalCelebration } from '../celebrate/GoalCelebration';
import { EarnedLock } from '../lock/EarnedLock';
import { PhoneBar } from './PhoneBar';
import { RunningTimer } from './RunningTimer';
import { SideMenu } from './SideMenu';

const note = 'mb-4 rounded-2xl px-4 py-3 text-[15px]';

function OfflineNote() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className={cn(note, 'bg-line-2')}>
      You're offline. This is your last saved copy, and your changes are sent when you're back online.
    </p>
  );
}

function VerifyNote() {
  const { user } = useAuth();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified) return null;
  return (
    <p role="status" className={cn(note, 'bg-accent-soft')}>
      Confirm your email ({user.email}) to appear on leaderboards.{' '}
      <Link to="/verify-email" className="textlink">
        Enter code
      </Link>{' '}
      or{' '}
      {sent ? (
        <span className="font-bold">look for the new code we just sent.</span>
      ) : (
        <button
          type="button"
          className="textlink"
          onClick={() => authApi.resendVerification(user.email).then(() => setSent(true))}
        >
          send a new one
        </button>
      )}
    </p>
  );
}

/** The frame around every signed-in page: the side menu (or the bar on phones), notes, and the running timer. */
export function AppShell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const wide = useWide();
  const session = useFocusSession(user?.id);
  const timer = session && (
    <RunningTimer key={session.blockId} session={session} card={wide && pathname !== '/today'} />
  );
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      {wide && <SideMenu>{timer}</SideMenu>}
      <main
        id="main"
        className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-5 pb-32 sm:px-6 md:pt-7 md:pr-8 md:pb-16 md:pl-4"
      >
        <OfflineNote />
        <VerifyNote />
        <Outlet />
      </main>
      {!wide && (
        <>
          {timer}
          <PhoneBar session={session} />
        </>
      )}
      <GoalCelebration />
      {user && <EarnedLock key={user.id} userId={user.id} />}
    </div>
  );
}
