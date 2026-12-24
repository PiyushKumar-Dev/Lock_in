import { achieveAndCelebrate, GoalCelebration } from '../celebrate/GoalCelebration';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { daysBetween, type CategoryDto } from '@lockin/shared';
import { useUpdateMe } from '../../features/settings/useMe';
import { todayFor } from '../../lib/dates';
import { useAuth } from '../../auth/AuthProvider';
import { authApi } from '../../api/auth';
import { cn } from '../../lib/cn';
import { currentTheme, setTheme } from '../../lib/theme';
import { Logo } from '../ui/Logo';
import { CategoryIcon } from '../../features/sections/CategoryIcon';
import { AddCategory } from '../../features/sections/AddCategory';
import { MORE_ICON } from './nav';
import { useNav } from './useNav';
import { useOnline } from '../../lib/offline';
import { NotificationBell } from './NotificationBell';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="border-b border-line bg-line-2 px-4 py-2 text-sm">
      You're offline. You're seeing your last saved copy; changes will be sent when you're back online.
    </div>
  );
}

function VerifyBanner() {
  const { user } = useAuth();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified) return null;
  return (
    <div role="status" className="border-b border-gold/40 bg-gold/10 px-4 py-2 text-sm">
      Confirm your email ({user.email}) to appear on leaderboards.{' '}
      <Link to="/verify-email" className="font-medium underline underline-offset-4">
        Enter code
      </Link>
      {' · '}
      {sent ? (
        <span className="text-muted">New code sent.</span>
      ) : (
        <button
          className="font-medium underline underline-offset-4"
          onClick={() => authApi.resendVerification(user.email).then(() => setSent(true))}
        >
          Send a new code
        </button>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, setThemeState] = useState(currentTheme);
  if (!user) return null;
  return (
    <div className="relative">
      <button
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-9 place-items-center rounded-full bg-board-3 text-sm font-semibold text-white"
      >
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="size-9 rounded-full object-cover" />
        ) : (
          initials(user.displayName)
        )}
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div
          role="menu"
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-line bg-surface p-1 text-sm shadow-sm"
        >
          <div className="px-3 py-2">
            <p className="font-medium">{user.displayName}</p>
            <p className="text-muted">@{user.username}</p>
          </div>
          <hr className="my-1 border-line-2" />
          <Link
            role="menuitem"
            to={`/u/${user.username}`}
            onClick={() => setOpen(false)}
            className="block w-full rounded-lg px-3 py-2 text-left hover:bg-line-2"
          >
            Your profile
          </Link>
          <button
            role="menuitem"
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-line-2"
            onClick={() => {
              const next = theme === 'dark' ? 'light' : 'dark';
              setTheme(next);
              setThemeState(next);
            }}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button
            role="menuitem"
            className="w-full rounded-lg px-3 py-2 text-left text-bad hover:bg-line-2"
            onClick={() => signOut()}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function MainGoalStrip() {
  const { user } = useAuth();
  const achieve = useUpdateMe(achieveAndCelebrate);
  const goal = user?.mainGoal;
  if (!user) return null;
  if (!goal)
    return (
      <p className="truncate text-sm text-muted">
        No main goal yet.{' '}
        <Link to="/settings/day" className="font-medium text-ink underline underline-offset-4">
          Set one
        </Link>
      </p>
    );
  const left = goal.targetDate ? daysBetween(todayFor(user.timezone), goal.targetDate) : null;
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <span className="hidden text-xs font-semibold tracking-wide text-muted uppercase sm:inline">
        Main goal
      </span>
      <Link to="/settings/day" className="truncate font-medium hover:underline">
        {goal.title}
        {goal.company && <span className="font-normal text-muted"> · {goal.company}</span>}
      </Link>
      {goal.done ? (
        <span className="shrink-0 rounded-md bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">
          Achieved
        </span>
      ) : (
        <>
          {left != null && (
            <span className="shrink-0 rounded-md bg-gold/15 px-2 py-0.5 text-xs font-semibold text-warn tabular-nums">
              {left > 1
                ? `${left} days left`
                : left === 1
                  ? '1 day left'
                  : left === 0
                    ? 'Due today'
                    : `${-left} days over`}
            </span>
          )}
          <button
            onClick={() => achieve.mutate(undefined)}
            disabled={achieve.isPending}
            className="hidden shrink-0 rounded-md border border-line px-2 py-0.5 text-xs font-medium text-muted hover:bg-line-2 hover:text-ink sm:inline"
          >
            Achieved it
          </button>
        </>
      )}
    </div>
  );
}

/** Phone bottom bar: four main pages plus "More", which opens every other page in a sheet. */
function PhoneBar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { pages, categories } = useNav();
  const main = pages.filter((n) => n.mobile);
  const rest = pages.filter((n) => !n.mobile);
  const inRest = pathname.startsWith('/c/') || rest.some((n) => pathname.startsWith(n.to));
  const item = (active: boolean) =>
    cn(
      'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium',
      active ? 'text-board-3 dark:text-gold' : 'text-muted',
    );
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-20 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" aria-hidden="true" />
          <nav
            id="more-menu"
            aria-label="More pages"
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            className="absolute inset-x-0 bottom-14 grid max-h-[70dvh] grid-cols-3 gap-1 overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-3"
          >
            {rest.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 rounded-xl py-3 text-xs font-medium',
                    isActive ? 'bg-board text-white dark:bg-board-3' : 'text-ink hover:bg-line-2',
                  )
                }
              >
                {n.icon}
                {n.label}
              </NavLink>
            ))}
            {categories.map((c) => (
              <NavLink
                key={c.id}
                to={`/c/${c.id}`}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-3 text-xs font-medium',
                    isActive ? 'bg-board text-white dark:bg-board-3' : 'text-ink hover:bg-line-2',
                  )
                }
              >
                <CategoryIcon icon={c.icon} color={c.color} />
                <span className="max-w-full truncate">{c.name}</span>
              </NavLink>
            ))}
            <Link
              to="/settings/categories"
              onClick={() => setOpen(false)}
              className="col-span-3 rounded-xl py-3 text-center text-sm font-medium text-muted hover:bg-line-2 hover:text-ink"
            >
              Add or change categories
            </Link>
          </nav>
        </div>
      )}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {main.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            onClick={() => setOpen(false)}
            className={({ isActive }) => item(isActive)}
          >
            {n.icon}
            {n.label}
          </NavLink>
        ))}
        <button
          aria-expanded={open}
          aria-controls="more-menu"
          onClick={() => setOpen((o) => !o)}
          className={item(open || inRest)}
        >
          {MORE_ICON}
          More
        </button>
      </nav>
    </>
  );
}

/** The categories a person added, under the app's own pages, with a way to add another right there. */
function MyCategories({ items }: { items: CategoryDto[] }) {
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const row = 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors';
  return (
    <nav aria-label="My categories" className="space-y-0.5 border-t border-line-2 pt-3">
      {items.map((c) => (
        <NavLink
          key={c.id}
          to={`/c/${c.id}`}
          className={({ isActive }) =>
            cn(
              row,
              isActive ? 'bg-board text-white dark:bg-board-3' : 'text-muted hover:bg-line-2 hover:text-ink',
            )
          }
        >
          <CategoryIcon icon={c.icon} color={c.color} />
          <span className="truncate">{c.name}</span>
        </NavLink>
      ))}
      {adding ? (
        <div className="py-1">
          <AddCategory
            autoFocus
            onCancel={() => setAdding(false)}
            onAdded={(c) => {
              setAdding(false);
              navigate(`/c/${c.id}`);
            }}
          />
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className={cn(row, 'w-full text-muted hover:bg-line-2 hover:text-ink')}
        >
          <span aria-hidden="true" className="grid size-5 place-items-center text-lg leading-none">
            +
          </span>
          Add category
        </button>
      )}
      <Link to="/settings/categories" className="block px-3 py-2 text-xs text-muted hover:underline">
        Edit menu
      </Link>
    </nav>
  );
}

export function AppShell() {
  const { pages, categories } = useNav();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 py-4 md:flex">
        <div className="px-2 pb-6">
          <Logo />
        </div>
        <div className="-mx-1 flex-1 space-y-3 overflow-y-auto px-1">
          <nav aria-label="Main" className="space-y-0.5">
            {pages.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-board text-white dark:bg-board-3'
                      : 'text-muted hover:bg-line-2 hover:text-ink',
                  )
                }
              >
                {n.icon}
                {n.label}
              </NavLink>
            ))}
          </nav>
          <MyCategories items={categories} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col pb-16 md:pb-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
          <div className="md:hidden">
            <Logo withText={false} />
          </div>
          <div className="min-w-0 flex-1">
            <MainGoalStrip />
          </div>
          <NotificationBell />
          <UserMenu />
        </header>
        <OfflineBanner />
        <VerifyBanner />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>

      <PhoneBar />
      <GoalCelebration />
    </div>
  );
}
