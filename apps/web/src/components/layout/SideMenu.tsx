import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AddCategory } from '../../features/sections/AddCategory';
import { CategoryIcon } from '../../features/sections/CategoryIcon';
import { cn } from '../../lib/cn';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { AccountMenu } from './AccountMenu';
import { NotificationBell } from './NotificationBell';
import { isOn, useNav } from './useNav';

const row = 'flex h-11 items-center gap-3 rounded-xl px-3 font-bold';
const quiet = 'text-muted hover:bg-line-2 hover:text-ink';

function Item({ to, icon, label, end }: { to: string; icon: ReactNode; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cn(row, 'min-w-0', isActive ? 'bg-surface text-ink' : quiet)}
    >
      {icon}
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

/** One main page, and the pages that belong to it while you are on one of them. */
function Group({ name }: { name: 'day' | 'progress' | 'people' }) {
  const { pathname } = useLocation();
  const [first, ...others] = useNav().group(name);
  if (!first) return null;
  const inside = [first, ...others].some((n) => isOn(pathname, n.to));
  return (
    <li>
      <Item to={first.to} icon={first.icon} label={first.label} />
      {inside && others.length > 0 && (
        <ul className="my-1 ml-5.5 space-y-0.5 border-l-2 border-line pl-2.5">
          {others.map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                className={({ isActive }) =>
                  cn(
                    'flex h-9 items-center rounded-lg px-3 text-[15px] font-bold',
                    isActive ? 'bg-surface text-ink' : quiet,
                  )
                }
              >
                {n.label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The categories a person added, with a way to add another right there. */
function Mine() {
  const nav = useNav();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  return (
    <nav aria-label="My categories" className="mt-6 space-y-1">
      <div className="flex items-center justify-between pr-1 pl-3 text-sm font-bold text-muted">
        My categories
        <Link to="/settings/categories" className="rounded-md px-1.5 py-0.5 hover:bg-line-2 hover:text-ink">
          Edit
        </Link>
      </div>
      {nav.categories.map((c) => (
        <Item
          key={c.id}
          to={`/c/${c.id}`}
          icon={<CategoryIcon icon={c.icon} color={c.color} />}
          label={c.name}
        />
      ))}
      {nav.group('mine').map((n) => (
        <Item key={n.to} to={n.to} icon={n.icon} label={n.label} />
      ))}
      {adding ? (
        <div className="pt-1">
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
        <button type="button" onClick={() => setAdding(true)} className={cn(row, quiet, 'w-full')}>
          <Icon name="plus" className="size-5.5" />
          Add category
        </button>
      )}
    </nav>
  );
}

/** The menu on the left from tablet width up. `children` sit above your name (the running timer). */
export function SideMenu({ children }: { children?: ReactNode }) {
  return (
    <aside className="sticky top-0 flex h-dvh flex-col px-4 py-5">
      <div className="mb-5 flex items-center justify-between pr-1 pl-2">
        <Link to="/today" aria-label="Lock-in, today" className="rounded-lg">
          <Logo />
        </Link>
        <NotificationBell />
      </div>
      <div className="-mx-1 flex-1 overflow-y-auto px-1 pb-4">
        <nav aria-label="Main">
          <ul className="space-y-1">
            <Group name="day" />
            <Group name="progress" />
            <Group name="people" />
          </ul>
        </nav>
        <Mine />
      </div>
      {children}
      <AccountMenu withName />
    </aside>
  );
}
