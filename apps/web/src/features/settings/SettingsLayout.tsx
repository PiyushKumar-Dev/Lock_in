import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Icon } from '../../components/ui/Icon';
import { cn } from '../../lib/cn';
import { useWide } from '../../lib/useWide';

const SECTIONS = [
  ['profile', 'Profile and lock', 'Your name, your lock and what you do'],
  ['day', 'Day and goal', 'When your day starts, the line to reach and your main goal'],
  ['categories', 'Menu and categories', 'What is in your menu'],
  ['templates', 'Day formats', 'The kinds of day you use again'],
  ['numbers', 'Daily numbers', 'Things you count every day'],
  ['privacy', 'Privacy', 'Who sees what'],
  ['data', 'Your data', 'Download a copy or bring in an old tracker'],
  ['account', 'Account', 'Email, password and deleting your account'],
] as const;

/** On phones the settings are a list, and each part opens on its own. Bigger screens show both at once. */
export function SettingsLayout() {
  const wide = useWide();
  const here = useLocation().pathname.split('/')[2];
  const section = SECTIONS.find(([to]) => to === here);

  if (!wide)
    return section ? (
      <>
        <PageHeader
          title={section[1]}
          sub={
            <Link to="/settings" className="inline-flex items-center gap-1 hover:text-ink">
              <Icon name="back" className="size-4" strokeWidth={3} />
              All settings
            </Link>
          }
        />
        <Outlet />
      </>
    ) : (
      <>
        <PageHeader title="Settings" />
        <nav aria-label="Settings sections">
          <ul className="card divide-y-2 divide-line-2 px-5">
            {SECTIONS.map(([to, label, about]) => (
              <li key={to}>
                <Link to={to} className="flex items-center gap-3 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold">{label}</span>
                    <span className="block text-sm text-muted">{about}</span>
                  </span>
                  <Icon name="next" className="size-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </>
    );

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="flex flex-wrap gap-1 lg:sticky lg:top-8 lg:flex-col lg:flex-nowrap"
        >
          {SECTIONS.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-3.5 py-2.5 font-bold',
                  isActive ? 'bg-surface text-ink' : 'text-muted hover:text-ink',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <Outlet />
      </div>
    </>
  );
}

/** /settings itself: the list on phones, the first part on bigger screens. */
export const SettingsIndex = () => (useWide() ? <Navigate to="profile" replace /> : null);
