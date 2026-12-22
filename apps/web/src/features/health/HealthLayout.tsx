import { NavLink, Outlet } from 'react-router-dom';
import { cn } from '../../lib/cn';

const TABS = [
  ['nutrition', 'Nutrition'],
  ['workouts', 'Workouts'],
] as const;

/** Health: nutrition and workouts. Private to you; never shown to friends, groups or feeds. */
export function HealthLayout() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Health sections"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          {TABS.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'h-9 rounded-md px-4 text-sm leading-9 font-medium text-muted transition-colors',
                  isActive ? 'bg-board text-white dark:bg-gold dark:text-board' : 'hover:bg-line-2',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="text-xs text-muted">🔒 Only you can see your health data.</p>
      </div>
      <Outlet />
    </div>
  );
}
