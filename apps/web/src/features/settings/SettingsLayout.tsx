import { NavLink, Outlet } from 'react-router-dom';
import { cn } from '../../lib/cn';

const TABS = [
  ['profile', 'Profile'],
  ['day', 'Day & goal'],
  ['categories', 'Menu & categories'],
  ['templates', 'Day formats'],
  ['numbers', 'Daily numbers'],
  ['privacy', 'Privacy'],
  ['data', 'Your data'],
  ['account', 'Account'],
] as const;

export function SettingsLayout() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted">Your profile, how your day is scored, privacy and your data.</p>
      </header>
      <nav
        aria-label="Settings sections"
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
      >
        {TABS.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                '-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap',
                isActive
                  ? 'border-board-3 text-ink dark:border-gold'
                  : 'border-transparent text-muted hover:text-ink',
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
